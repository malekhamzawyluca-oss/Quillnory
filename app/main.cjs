'use strict';
const {app,BrowserWindow,ipcMain,session,dialog,clipboard,Menu,shell}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {Library,provider,build,generate,clean,instruction,applicable}=require('./core.cjs');
const {transform}=require('./tools.cjs');
const {validate,filesOf}=require('./evidence.js');
const {validateRoutine,markedTasks,generateRoutine,modify,asText}=require('./routines.cjs');
const entry=pathToFileURL(path.join(__dirname,'index.html')).href;
const local=process.env.LOCALAPPDATA||app.getPath('appData');
const profile=process.env.QUILLNORY_DATA_DIR && path.isAbsolute(process.env.QUILLNORY_DATA_DIR)
  ? process.env.QUILLNORY_DATA_DIR : path.join(local,'Quillnory');
app.setName('Quillnory');
app.setAppUserModelId('Quillnory.Local.Desktop');
app.setPath('userData',profile);
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-http-cache');

let win,db,active,temporary;
function push(event){
  if(win&&!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('progress',event);
}
function current(id){return temporary?.id===id&&id?temporary:id?db.get(id):null}
function load(id){
  const chat=current(id);
  if(!chat)throw Error('Chat not found.');
  return chat;
}
function result(chat){return {chat,recent:db.recent(),boards:db.boards()}}
async function send(input){
  if(active)throw Error('Stop the active reply first.');
  const prefs=db.settings();
  const chat=input.id?load(input.id):{id:randomUUID(),title:'',temporary:!!input.temporary,turns:[]};
  const prompt=input.tool?input.prompt:clean(input.prompt,50000);
  if(typeof prompt!=='string'||!prompt.trim())throw Error('Write a message first.');
  const turn={id:randomUUID(),prompt,at:Date.now(),answer:'',state:'done'};
  if(input.routine){
    turn.routine=validateRoutine(input.routine);
    turn.files=validate(input.files);
    if(!turn.files.length)throw Error('Add a document or paste notes first.');
    turn.local=['marked','pairs'].includes(turn.routine.kind);
    turn.model=turn.local?'Local tool':prefs.model;
    turn.prompt=turn.routine.name;
    turn.state='interrupted';
    if(turn.local){
      const start=performance.now();
      Object.assign(turn,markedTasks(turn.files,turn.routine.kind),{state:'done'});
      turn.answer=asText(turn);
      turn.ms=performance.now()-start;
    }
  }else if(input.tool){
    const start=performance.now();
    if(input.files?.length&&input.tool==='diff')turn.files=validate(input.files);
    const list=chat.temporary&&input.list&&['original','az','za'].includes(input.list.order)&&
      ['plain','bullets','numbered'].includes(input.list.format)&&typeof input.list.dedupe==='boolean'?input.list:prefs.list;
    const output=transform(input.tool,prompt,input.other||'',list);
    Object.assign(turn,output,{other:input.other||'',ms:performance.now()-start,model:'Local tool'});
  } else {
    if(Buffer.byteLength(prompt)>8000) throw Error('For longer text, attach a file and ask a shorter question (up to 8 KB).');
    turn.files=validate(filesOf(input));
    turn.model=prefs.model;
    turn.style=prefs.style;
    turn.reasoning=input.reasoning===true;
    turn.state='interrupted';
  }
  if(!chat.title&&turn.routine)chat.title=turn.routine.name+' · '+(turn.files[0].name==='Pasted notes'?turn.files[0].text.replace(/\s+/g,' ').slice(0,42):turn.files[0].name.slice(0,42));
  if(!chat.title) chat.title=turn.tool?turn.name+' · '+prompt.split('\n')[0].slice(0,40):prompt.replace(/\s+/g,' ').slice(0,65);
  const rules=chat.temporary?[]:db.rules();
  const previous=chat.turns.findIndex(t=>t.id===input.retryOf);
  const history=previous<0?chat:{...chat,turns:chat.turns.slice(0,previous)};
  const context=turn.tool||turn.routine?null:build(history,turn,rules,prefs.style);
  if(context) Object.assign(turn,{used:context.used,partial:context.partial,sourceLines:context.sourceLines});
  chat.turns.push(turn);
  if(chat.temporary) temporary=chat;
  db.save(chat);
  if(turn.tool||turn.local) return result(chat);
  const request=new AbortController();
  active=request;
  push({kind:'begin',...result(chat)});
  try{
    if(turn.routine){
      const applied=applicable(rules,turn.routine.name+' '+turn.routine.focus);
      const stats=await generateRoutine(turn,applied,request.signal,
        label=>push({kind:'stage',label}),generate);
      Object.assign(turn,stats,{state:'done'});
      turn.answer=asText(turn);
    }else{
      const stats=await generate(turn.model,context.messages,request.signal,chunk=>{
        turn.answer+=chunk;
        push({kind:'token',chunk});
      },{reasoning:turn.reasoning});
      Object.assign(turn,stats,{state:'done'});
    }
  }catch(e){
    if(request.signal.aborted) turn.state='stopped';
    else{
      turn.state='error';
      turn.error=e.name==='TimeoutError'?'The model timed out. Try a shorter question.':
        /^(No generated items|Ollama|The local connection|The model|Select an installed)/.test(e.message)?e.message:
        'Ollama is unavailable. Open the model menu to reconnect or use a local tool.';
    }
  } finally{active=null}
  if(!db)return;
  db.save(chat);
  return result(chat);
}
function handle(name,fn){
  ipcMain.handle(name,(event,...args)=>{
    if(event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==entry)throw Error('Invalid window.');
    return fn(...args);
  });
}
async function createDesktopShortcut(){
  if(!app.isPackaged || path.basename(process.execPath).toLowerCase()!=='quillnory.exe'){
    throw Error('Open the packaged app to create a shortcut.');
  }
  const link=path.join(app.getPath('desktop'),'Quillnory.lnk');
  let mode='create';
  if(fs.existsSync(link)){
    const prior=shell.readShortcutLink(link);
    if(path.resolve(prior.target).toLowerCase()===path.resolve(process.execPath).toLowerCase())return true;
    if(path.basename(prior.target).toLowerCase()!=='quillnory.exe'||prior.description!=='Open Quillnory'||prior.args)
      throw Error('A different shortcut uses that name. Rename it first to keep it.');
    const choice=await dialog.showMessageBox(win,{type:'question',title:'Quillnory',
      message:'Point the desktop shortcut to this version?',detail:'The previous app folder will stay in place.\n\nNew target\n'+process.execPath,
      buttons:['Cancel','Update shortcut'],defaultId:0,cancelId:0});
    if(choice.response!==1)return false;
    const current=shell.readShortcutLink(link);
    if(current.target!==prior.target||current.args!==prior.args||current.description!==prior.description)
      throw Error('The shortcut changed. Check it and try again.');
    mode='update';
  }
  const options={target:process.execPath,cwd:path.dirname(process.execPath),description:'Open Quillnory',icon:process.execPath,iconIndex:0};
  if(!shell.writeShortcutLink(link,mode,options))throw Error('Windows could not create the desktop shortcut.');
  return true;
}
function bind(){
  handle('shortcut',createDesktopShortcut);
  handle('initial',()=>({settings:db.settings(),recent:db.recent(),boards:db.boards(),rules:db.rules(),version:app.getVersion()}));
  handle('provider',start=>provider(start===true));
  handle('recent',q=>db.recent(q));
  handle('routines',()=>db.routines());
  handle('saveRoutine',item=>db.saveRoutine(item));
  handle('deleteRoutine',id=>db.deleteRoutine(id));
  handle('updateItem',(chatId,turnId,change)=>{
    if(active)throw Error('Wait for the current reply to finish.');
    const chat=load(chatId);
    const turn=chat.turns.find(t=>t.id===turnId);
    if(!turn?.routine || turn.state!=='done')throw Error('This result is unavailable.');
    modify(turn,change);
    db.save(chat);
    return {turn,recent:db.recent(),boards:db.boards()};
  });
  handle('templates',()=>db.templates());
  handle('saveTemplate',item=>db.saveTemplate(item));
  handle('deleteTemplate',id=>db.deleteTemplate(id));
  handle('settings',patch=>db.settings(patch));
  handle('load',id=>load(id));
  handle('forgetTemporary',()=>{if(!active)temporary=null});
  handle('rule',(action,data)=>db.rule(action,data));
  handle('instruction',text=>instruction(clean(text,8000)));
  handle('match',prompt=>applicable(db.rules(),clean(prompt,8000)).map(r=>r.id));
  handle('rename',(id,title)=>{if(!active)db.rename(id,title);return {recent:db.recent(),boards:db.boards()}});
  handle('remove',id=>{if(!active)db.remove(id);return {recent:db.recent(),boards:db.boards()}});
  handle('send',send);
  handle('stop',()=>active?.abort());
  handle('copy',text=>{if(typeof text==='string'&&text.length<=6000000)clipboard.writeText(text)});
  handle('export',async id=>{
    const chat=load(id);
    const choice=await dialog.showSaveDialog(win,{title:'Export chat',defaultPath:'Quillnory chat.md',filters:[{name:'Markdown',extensions:['md']}]});
    if(choice.canceled||!choice.filePath)return false;
    if(path.extname(choice.filePath).toLowerCase()!=='.md')throw Error('Use a .md file name.');
    const lines=['# '+chat.title,''];
    for(const t of chat.turns){
      lines.push('## You','',t.prompt,'');
      if(t.other)lines.push('Second text','',t.other,'');
      for (const [i,file] of filesOf(t).entries())lines.push('Source '+String.fromCharCode(65+i)+' · '+file.name,'');
      lines.push('## '+(t.name||'Quillnory')+' · '+(t.tool||t.local?'Local tool':t.parent?t.parent+' preset':t.state==='done'?t.model:'Local model'),'',t.answer||'('+t.state+')','');
    }
    await fs.promises.writeFile(choice.filePath,lines.join('\n'),'utf8');
    return true;
  });
  handle('window',action=>{
    if(action==='min')win.minimize();
    if(action==='max')win.isMaximized()?win.unmaximize():win.maximize();
    if(action==='close')win.close();
  });
}
function open(){
  fs.mkdirSync(profile,{recursive:true});
  db=new Library(path.join(profile,'library.sqlite'));
  Menu.setApplicationMenu(null);
  const ses=session.fromPartition('quillnory-session',{cache:false});
  ses.setPermissionRequestHandler((_w,_p,callback)=>callback(false));
  ses.setPermissionCheckHandler(()=>false);
  ses.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*','ws://*/*','wss://*/*','ftp://*/*']},(_,cb)=>cb({cancel:true}));
  ses.on('will-download',e=>e.preventDefault());
  win=new BrowserWindow({title:'Quillnory',width:1240,height:840,minWidth:770,minHeight:590,show:false,frame:false,
    backgroundColor:'#f9faff',icon:path.join(__dirname,'assets','quillnory.ico'),
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),session:ses,sandbox:true,contextIsolation:true,
      nodeIntegration:false,webSecurity:true,spellcheck:false,devTools:false,webviewTag:false}});
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.webContents.on('will-attach-webview',e=>e.preventDefault());
  win.on('maximize',()=>push({kind:'size',max:true}));
  win.on('unmaximize',()=>push({kind:'size',max:false}));
  win.once('ready-to-show',()=>win.show());
  bind();
  win.loadURL(entry);
}
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.show();win.focus()}});
  app.once('window-all-closed',()=>app.quit());
  app.on('before-quit',()=>{active?.abort();db?.close();db=null;temporary=null});
  app.whenReady().then(open).catch(err=>{dialog.showErrorBox('Quillnory could not start',err.message);app.quit()});
}
