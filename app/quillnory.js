'use strict';
const $=id=>document.getElementById(id);
const api=window.quillnory;
const md=window.markdownit({html:false,linkify:false,breaks:true,typographer:false,maxNesting:20});
md.disable(['link','image','autolink']);
const systemTheme=matchMedia('(prefers-color-scheme: dark)');
const state={reasoning:false,chat:null,temporary:false,busy:false,reading:false,files:[],rules:[],recent:[],settings:{},provider:{models:[]},matched:[],version:''};
const modal=$('modal'), pop=$('popover'), input=$('prompt'), scroller=$('conversation');
let timer,waiting,scrollLock=false,matchSequence=0,anchor,checking=false;
function el(tag,cls='',text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
}
function glyph(node,name){
  if(!glyphs[name])throw Error('Missing icon '+name);
  node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[name]+'</svg>';
  return node;
}
function ico(name,cls=''){return glyph(el('i',cls),name)}
function button(cls,label,action,icon){
  const b=el('button',cls);if(icon)b.append(ico(icon));
  if(cls==='icon'||cls==='copycode'){b.title=label;b.setAttribute('aria-label',label)}
  else if(label)b.append(document.createTextNode(label));
  b.onclick=action;return b;
}
function option(name,detail,icon,action,selected=false){
  const b=button('option'+(selected?' selected':''),'',action,icon);
  const t=el('span','vstack');t.append(el('strong','',name));
  if(detail)t.append(el('small','',detail));
  b.append(t);if(selected)b.append(ico('check'));
  return b;
}
function errorText(e){return String(e?.message||e).replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'')}
function toast(msg){
  const node=$('toast');node.hidden=false;node.textContent=msg;
  clearTimeout(timer);timer=setTimeout(()=>node.hidden=true,3200);
}
function report(e){
  const message=errorText(e);
  if(!modal.open)return toast(message);
  let line=modal.querySelector('.inlineError');
  if(!line){line=el('div','inlineError');line.setAttribute('role','alert');modal.append(line)}
  line.textContent=message;
}
window.addEventListener('unhandledrejection',e=>{report(e.reason);e.preventDefault()});
for(const node of document.querySelectorAll('[data-i]')){
  glyph(node,node.dataset.i);
  if(node.title)node.setAttribute('aria-label',node.title);
}
function dismiss(){if(modal.open)modal.close();hideMenu()}
function hideMenu(){pop.hidden=true;anchor=null;pop.replaceChildren()}
function popup(target,nodes,placement='down'){
  if(!pop.hidden&&anchor===target){hideMenu();return}
  hideMenu();anchor=target;
  pop.replaceChildren(...nodes);pop.hidden=false;
  const r=target.getBoundingClientRect(),w=pop.offsetWidth,h=pop.offsetHeight;
  let x=r.left,y=placement==='up'?r.top-h-7:r.bottom+7;
  if(placement==='right')x=r.right-w;
  if(y+h>innerHeight-10)y=r.top-h-7;
  pop.style.left=Math.max(10,Math.min(x,innerWidth-w-10))+'px';
  pop.style.top=Math.max(10,Math.min(y,innerHeight-h-10))+'px';
}
document.addEventListener('pointerdown',e=>{if(!pop.hidden&&!pop.contains(e.target)&&!anchor?.contains(e.target))hideMenu()});
pop.addEventListener('click',e=>{if(e.target.closest('button'))hideMenu()});
window.addEventListener('resize',hideMenu);
function show(title,cls='',back){
  hideMenu();modal.className='scroll '+cls;modal.replaceChildren();
  const top=el('div','heading');
  if(back)top.append(button('icon','Back',back,'arrow-left'));
  const name=el('h2','',title);name.id='dialogTitle';
  top.append(name,button('icon','Close dialog',dismiss,'x'));modal.append(top);
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();
});
function footer(...buttons){
  const node=el('div','footer');node.append(...buttons);modal.append(node);
}
function field(parent,label,node){
  const l=el('label','',label);l.htmlFor=node.id;parent.append(l,node);return node;
}
function textBox(id,value='',multi=false,placeholder=''){
  const node=el(multi?'textarea':'input');node.id=id;node.value=value;node.placeholder=placeholder;
  if(!multi)node.type='text';
  return node;
}
function selectBox(id,options,value){
  const s=el('select');s.id=id;
  for(const [key,label] of Object.entries(options)){const o=el('option','',label);o.value=key;s.append(o)}
  s.value=value;return s;
}
function config(title,desc,control){
  const row=el('div','config'),description=el('div','vstack');
  description.append(el('strong','',title),el('small','',desc));
  row.append(description);if(control){if(control.tagName!=='BUTTON')control.setAttribute('aria-label',title);row.append(control)}
  modal.append(row);
}
function confirmAction(title,copy,label,action){
  show(title);modal.append(el('p','',copy));
  footer(button('secondary','Cancel',dismiss),button('destroy',label,async()=>{await action();dismiss()}));
}
function modelLabel(name){
  const preset=state.provider.models.find(m=>m.name===name)?.parent;
  if(preset&&preset!==name)return readableModel(preset)+' · Preset';
  return readableModel(name);
}
function readableModel(name){
  return ({'qwen3.5:9b':'Qwen 3.5','llama3.2:3b':'Llama 3.2'})[name]||name?.replace(/:latest$/,'')||'Select model';
}
function modelSize(model){return model?.size?.replace('.0B','B')||''}
function setTheme(){document.body.classList.toggle('dark',state.settings.theme==='Dark'||(state.settings.theme==='System'&&systemTheme.matches))}
systemTheme.onchange=setTheme;
async function savePrefs(patch){
  state.settings=await api.settings(patch);setTheme();updateProvider();
}
function updateProvider(){
  const p=state.provider;
  const model=p.models.find(m=>m.name===state.settings.model);
  const ready=!!model&&p.online;
  document.body.classList.toggle('online',ready);
  document.body.classList.toggle('offline',!ready&&!checking);
  $('modelName').textContent=ready?modelLabel(model.name):checking?'Checking Ollama…':p.online?'Select model':'Ollama offline';
  $('modelSize').textContent=modelSize(model);
  $('localTitle').textContent=ready?'Local · Online':checking?'Connecting':p.online&&p.models.length?'No model selected':'Local tools ready';
  $('localDetail').textContent=ready?'Ollama is ready':checking?'Checking Ollama…':p.online?(p.models.length?'Choose a local model':'No chat models found'):'Ollama is offline';
  $('style').querySelector('span').textContent=state.settings.style;
  $('reason').hidden=!model?.thinking;
  if(!model?.thinking)state.reasoning=false;
  updateComposer();
}
async function refresh(start=true){
  if(checking)return;
  checking=true;updateProvider();
  try{
    state.provider=await api.provider(start);
    if(state.provider.models.length&&!state.settings.model)state.settings=await api.settings({model:state.provider.models[0].name});
  }finally{
    checking=false;updateProvider();
    if(modal.open&&modal.classList.contains('setup')&&modal.querySelector('[data-waiting]'))chatSetup();
  }
}
function models(target){
  const p=state.provider;
  const nodes=[el('div','label','Ollama  ·  On this PC')];
  for(const m of p.models){
    nodes.push(option(modelLabel(m.name)+'  '+modelSize(m),m.parent?'Local preset for '+m.parent:m.name,'cpu',async()=>{
      if(state.busy)return toast('Stop the current reply before switching models.');
      await savePrefs({model:m.name});toast('Using '+modelLabel(m.name));input.focus();
    },state.settings.model===m.name));
  }
  if(!p.models.length)nodes.push(el('div','explain',checking?'Checking for installed models…':p.online?'Ollama is running. Add a local chat model to begin.':'Ollama is offline. Your draft stays here while you connect.'));
  nodes.push(button('option','Local chat setup',chatSetup,'circle-help'));
  nodes.push(el('hr'),button('option',p.online?'Refresh models':'Reconnect Ollama',async()=>{await refresh();toast(state.provider.online?'Local model list refreshed':'Open Ollama and try again.')},'refresh-cw'));
  popup(target,nodes,target===$('status')?'up':'down');
}
function chatSetup(){
  show('Local chat setup','setup');
  const p=state.provider;
  const current=p.models.find(m=>m.name===state.settings.model);
  const busy=checking? 'Checking Ollama…' : '';
  config('1  ·  Ollama',busy || (p.online?'Connected on this PC at 127.0.0.1:11434.':
    p.installed?'Ollama was found but did not respond. Open it and try again.':
    'Open Ollama on this PC. If you need it, the Windows installer is at ollama.com/download/windows.'),
    !p.online&&!p.installed&&!checking?button('secondary','Copy link',async event=>{
      const button=event.currentTarget;
      await api.copy('https://ollama.com/download/windows');button.textContent='Copied';
    },'copy'):null);
  config('2  ·  Local model',current?'Selected '+current.name+'. You can change it in the top bar.':
    p.models.length?'Choose an installed model from the top bar.':
    'In Ollama, download a chat model that fits your PC. Choose a local model. Cloud models are hidden here.');
  config('3  ·  First message',current?'You’re ready. Try asking “What is 138 + 47?”':
    'Once your model is ready, check the connection here and return to your draft.');
  modal.append(el('p','desc','Without a model you can still clean lists, compare text, format JSON and find quotes in attached files.'));
  const retry=button('primary',checking?'Checking…':'Check connection',async()=>{
    retry.disabled=true;retry.textContent='Checking…';
    retry.dataset.waiting='true';
    await refresh();
  },'refresh-cw');
  if(checking){retry.disabled=true;retry.dataset.waiting='true'}
  const finish=button('primary',current?'Back to chat':'Choose model',()=>{
    dismiss();if(current)input.focus();else models($('modelBtn'));
  });
  footer(button('secondary','Local tools',tools,'blocks'),!checking&&p.models.length?finish:retry);
}
function preferences(){
  show('Settings');
  const theme=selectBox('theme',{Light:'Light',Dark:'Dark',System:'System'},state.settings.theme);
  theme.onchange=()=>savePrefs({theme:theme.value});
  config('Appearance','Choose the window theme.',theme);
  const style=selectBox('replyStyle',{Balanced:'Balanced',Brief:'Brief',Detailed:'Detailed'},state.settings.style);
  style.onchange=()=>savePrefs({style:style.value});
  config('Reply style','Applies to future answers.',style);
  config('Local inference',state.provider.online?'Ollama · 127.0.0.1:11434 · '+state.provider.models.length+' installed chat models':'Ollama is offline. Local tools still work.',
    button('secondary','Refresh',async()=>{await refresh();preferences()},'refresh-cw'));
  if(!state.provider.models.length)config('Chat setup','Check what you need to start a local conversation.',button('secondary','Local chat setup',chatSetup,'circle-help'));
  config('Privacy','Saved chats, attached text and memories stay in a local SQLite file under %LOCALAPPDATA%\\Quillnory. Anyone with access to your Windows account can read it. Temporary chats skip this library and saved memories.');
  config('Desktop shortcut','Add an icon for this copy of Quillnory.',button('secondary','Create shortcut',async()=>{
    if(await api.shortcut()){dismiss();toast('Quillnory is ready on your desktop.')}
  }));
  config('Keyboard shortcuts','Ctrl + /  Quick actions     ·     Ctrl + J  Routines     ·     Ctrl + N  New chat     ·     Ctrl + K  Search     ·     Ctrl + B  Sidebar     ·     Ctrl + M  Memory     ·     Shift + Enter  New line     ·     Esc  Stop or close');
  modal.append(el('p','desc','Quillnory '+state.version+'  ·  No cloud fallback. Responses can contain mistakes.'));
}
function history(){
  renderResume();
  const list=$('history');list.replaceChildren();
  if(!state.recent.length)list.append(el('div','emptyHistory','Your conversations will appear here.'));
  for(const item of state.recent){
    const row=el('div','histrow'+(item.id===state.chat?.id?' active':''));
    const b=button('open',item.title,()=>openChat(item.id));b.title=item.title;
    const menu=button('icon','Options for '+item.title,()=>chatOptions(item,menu),'ellipsis');
    row.append(b,menu);list.append(row);
  }
}
function free(){
  if(state.busy){toast('Stop the reply before changing chats.');return false}
  if(state.reading){toast('The document is still opening.');return false}
  return true;
}
// Unsent drafts live only in this window and are never copied to SQLite.
const drafts=new Map();
function keepDraft(){
  if(state.temporary)return;
  const id=state.chat?.id||'';
  const sent=Evidence.filesOf(state.chat?.turns.at(-1));
  const changed=state.files.length!==sent.length||state.files.some((file,i)=>
    file.text!==sent[i]?.text||file.name!==sent[i]?.name);
  if(input.value||changed)drafts.set(id,{text:input.value,files:state.files.slice()});
  else drafts.delete(id);
}
function confirmLeavingTemporary(next){
  if(!state.temporary||(!state.chat&&!state.files.length&&!input.value))return false;
  confirmAction('Leave temporary chat?','This conversation and its unsent draft will disappear.','Leave chat',next);
  return true;
}
function newChat(temp=false,force=false){
  if(!free())return;
  if(!force&&confirmLeavingTemporary(()=>newChat(temp,true)))return;
  if(!force)keepDraft();
  dismiss();
  if(state.temporary)api.forgetTemporary();
  state.chat=null;state.temporary=temp;state.reasoning=false;state.files=[];input.value='';paint();input.focus();
}
async function openChat(id,turnId,force=false){
  if(!free())return;
  if(!force&&confirmLeavingTemporary(()=>openChat(id,turnId,true)))return;
  keepDraft();
  dismiss();if(state.temporary)await api.forgetTemporary();
  state.chat=await api.load(id);state.temporary=false;state.reasoning=false;
  const prior=drafts.get(id);
  input.value=prior?.text||'';
  state.files=prior?.files.slice()||Evidence.filesOf(state.chat.turns.at(-1)).slice();
  paint();input.focus();
  if(turnId)focusTurn(turnId);
}
function chatOptions(item,target){
  const nodes=[
    button('option','Rename',()=>{
      if(!free())return;
      show('Rename chat');const name=textBox('rename',item.title);name.maxLength=85;
      const save=async()=>{
        if(!name.value.trim())return report('Give this chat a name.');
        Object.assign(state,await api.rename(item.id,name.value));
        if(item.id===state.chat?.id)state.chat.title=name.value.trim();
        history();dismiss();
      };
      name.onkeydown=e=>{if(e.key==='Enter')save()};modal.append(name);
      footer(button('secondary','Cancel',dismiss),button('primary','Save',save));name.select();
    },'pencil'),
    button('option','Export Markdown',async()=>{if(free()&&await api.export(item.id))toast('Chat exported.')},'download'),
    el('hr'),
    button('option danger','Delete chat',()=>{
      if(!free())return;
      confirmAction('Delete this chat?','“'+item.title+'” and its saved attachments will be removed. Memories are managed separately.','Delete chat',async()=>{
        Object.assign(state,await api.remove(item.id));
        drafts.delete(item.id);
        if(state.chat?.id===item.id)newChat(false,true);else history();
      });
    },'trash-2')
  ];
  popup(target,nodes,target===$('chatMenu')?'right':'down');
}
function searchChats(){
  show('Search chats','wide');
  const box=textBox('query','',false,'Search titles and messages…'),results=el('div','scroll');results.id='searchResults';
  modal.append(box,results);let seq=0;
  async function update(){
    const n=++seq,rows=await api.recent(box.value);
    if(n!==seq)return;
    results.replaceChildren();
    if(!rows.length)results.append(el('div','empty',box.value?'No matching chats.':'No chats saved yet.'));
    for(const chat of rows.slice(0,100)){
      const row=button('option','',()=>openChat(chat.id),'message-square');
      row.append(el('span','',chat.title),el('small','',new Date(chat.updated).toLocaleDateString()));results.append(row);
    }
  }
  box.oninput=update;box.onkeydown=e=>{if(e.key==='Enter')results.querySelector('button')?.click()};
  update();box.focus();
}
function updateMemory(){
  const n=state.rules.filter(r=>r.enabled).length;$('ruleCount').textContent=n||'';
  const seq=++matchSequence;
  if(!n||state.temporary){$('useMemory').hidden=true;state.matched=[];return}
  api.match(input.value).then(ids=>{
    if(seq!==matchSequence)return;
    state.matched=ids;const b=$('useMemory');b.hidden=!ids.length;
    b.replaceChildren(ico('layers'),el('span','',ids.length+' '+(ids.length===1?'memory':'memories')));
    b.title='View the saved instructions that match this message';
  });
}
async function changeRule(action,item){
  state.rules=await api.rule(action,item);updateMemory();
}
function memoryList(ids){
  show(ids?'Matched memories':'Memory','wide',ids?()=>memoryList():undefined);
  modal.append(el('p','',ids?'These preferences were selected for the message. You can change which ones apply next time.':'Save a correction once and reuse it in other chats. A topic matches a whole word or phrase. Leave it blank to apply everywhere.'));
  const box=el('div','ruleList scroll');
  const rules=state.rules.filter(r=>!ids||ids.includes(r.id));
  if(!rules.length){
    const empty=el('div','empty');
    empty.append(el('strong','',ids?'These memories have been removed.':'No saved memories yet'));
    if(!ids)empty.append('Try “Use a checklist and include a short break” for the topic “study plan”.');
    box.append(empty);
  }
  for(const r of rules){
    const row=el('div','rule'),header=el('div','row'),actions=el('div','row');
    const toggle=button('switch'+(r.enabled?' on':''),'',async()=>{await changeRule('toggle',r);memoryList(ids)});
    toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(r.enabled));toggle.setAttribute('aria-label','Use this memory');
    header.append(el('span','scope',r.scope?'For '+r.scope:'All chats'),el('span','spacer'),toggle);
    actions.append(button('chip','Edit',()=>editRule(r),'pencil'));
    if(r.history.length) {
      const undo=button('chip','Undo edit',async()=>{await changeRule('undo',r);memoryList(ids)},'undo-2');
      undo.title='Restore: '+r.history[0].text;actions.append(undo);
    }
    actions.append(el('span','spacer'),button('chip danger','Remove',()=>{
      confirmAction('Remove this memory?','This deletes the instruction and its previous versions. Saved conversations stay as they are.','Remove',async()=>{await changeRule('delete',r);setTimeout(()=>memoryList(ids),0)});
    },'trash-2'));
    row.append(header,el('p','',r.text),actions);box.append(row);
  }
  modal.append(box);footer(button('secondary','Done',dismiss),button('primary','Add memory',()=>editRule(), 'plus'));
}
function editRule(rule={},fromInput=false,turn){
  show(rule.id?'Edit memory':turn?'Teach Quillnory':'Add memory','',fromInput||turn?undefined:()=>memoryList());
  modal.append(el('p','',fromInput?'Review what to remember before saving it on this PC.':'Tell Quillnory how to improve the next reply. Keep passwords and private details out of memory.'));
  const text=textBox('ruleText',rule.text||'',true,'Use a checklist and include a short break.');
  text.rows=4;
  const count=el('p','desc');
  count.id='memoryLength';
  text.setAttribute('aria-describedby',count.id);
  const updateCount=()=>{
    const length=text.value.trim().length;
    count.textContent=length>350?'Shorten by '+(length-350)+' characters to save.':length+' / 350 characters';
    count.classList.toggle('danger',length>350);
    text.setAttribute('aria-invalid',String(length>350));
  };
  text.addEventListener('input',updateCount);
  updateCount();
  const scope=textBox('ruleScope',rule.scope||'',false,'e.g. study plan, exam prep');scope.maxLength=80;
  field(modal,'Instruction',text);modal.append(count);field(modal,'Topics (optional)',scope);
  modal.append(el('p','desc','Separate phrases with commas. Blank applies to all saved chats. Temporary chats skip memory.'));
  const save=async(retry=false)=>{
    if(!text.value.trim()||text.value.trim().length>350)return report('Use 1–350 characters for this memory.');
    if(retry&&state.busy)return report('Wait for the current reply to finish.');
    await changeRule('save',{id:rule.id,text:text.value,scope:scope.value});
    if(fromInput){input.value='';resizeInput()}
    dismiss();input.focus();
    if(retry){
      if(!(await api.match(turn.prompt)).includes(state.rules[0].id))return toast('Saved. This topic does not match the original message.');
      await run({prompt:turn.prompt,files:Evidence.filesOf(turn),routine:turn.routine,retryOf:turn.id});return;
    }
    toast(rule.id?'Memory updated. You can undo this edit.':'Saved to memory.');
  };
  if(turn)footer(button('secondary','Save memory',()=>save()),button('primary','Save and retry',()=>save(true),'refresh-cw'));
  else footer(fromInput?button('secondary','Send as message',()=>{dismiss();submit(true)}):button('secondary','Cancel',dismiss),button('primary','Save memory',()=>save(),'check'));
  text.focus();
}
function tools(){
  show('Local tools');
  modal.append(el('p','','Work with pasted text right on your PC. These tools run without a model.'));
  const grid=el('div','toolsgrid');
  for(const [key,name,desc,icon,color] of [
    ['list','Clean a list','Trim, sort and remove duplicates.','list-checks','mint'],
    ['diff','Compare text','See exactly which lines changed.','columns-2','sky'],
    ['json','Format JSON','Check syntax and indent your data.','braces','lilac'],
    ['calc','Calculator','Calculate with decimals, fractions and powers.','calculator','sky'],
    ['marked','Find marked tasks','Turn TODO lines and checkboxes into a checklist.','clipboard-check','mint'],
    ['pairs','Import study cards','Practice question and answer pairs.','book-copy','sky']
  ]){
    const row=option(name,desc,null,()=>starters[key]?openRoutine(starters[key]):toolForm(key));
    row.prepend(ico(icon,'badge '+color));row.append(ico('chevron-right'));grid.append(row);
  }
  modal.append(grid);
}
function toolForm(key,prior){
  if(!free())return;
  if(key==='calc')return calculatorDialog(prior?.prompt||'');
  show(({list:'Clean a list',diff:'Compare text',json:'Format JSON'})[key],'wide',tools);
  const wrap=el('div','split'),a=el('div'),b=el('div');
  const first=textBox('toolInput',prior?.prompt??input.value??'',true,key==='list'?'Pear\napple\nPear\nMango':key==='diff'?'Original text…':'{"name":"Quillnory","local":true}');
  const second=textBox('toolOther',prior?.other||'',true,'Updated text…');
  first.maxLength=50000;second.maxLength=50000;
  first.rows=second.rows=key==='list'?7:10;
  if(key!=='list')first.classList.add('mono');
  field(a,key==='list'?'One item per line':key==='diff'?'Before':'JSON input',first);wrap.append(a);
  if(key==='diff'){field(b,'After',second);wrap.append(b)}
  modal.append(wrap);
  const prefs=state.settings.list;
  const order=selectBox('order',{az:'A to Z',za:'Z to A',original:'Keep original order'},prefs.order);
  const format=selectBox('format',{plain:'Plain text',bullets:'Bullets',numbered:'Numbered'},prefs.format);
  const dedupe=el('input');dedupe.type='checkbox';dedupe.id='dedupe';dedupe.checked=prefs.dedupe;
  if(key==='list'){
    const choices=el('div','split'),col1=el('div'),col2=el('div');
    field(col1,'Sort',order);field(col2,'Output',format);choices.append(col1,col2);
    const check=el('label','checkrow');check.append(dedupe,'Remove duplicates, ignoring case');
    modal.append(choices,check,el('p','desc',state.temporary?'List settings apply to this run only.':'Quillnory remembers these list settings on this PC.'));
  }
  const go=async()=>{
    if(!first.value.trim())return report('Paste some text to get started.');
    if(key==='diff'&&[first,second].some(n=>n.value.split('\n').length>1000))return report('Compare up to 1,000 lines per side.');
    if(key==='list'&&!state.temporary)await savePrefs({list:{order:order.value,format:format.value,dedupe:dedupe.checked}});
    dismiss();await run({tool:key,prompt:first.value,other:second.value,list:{order:order.value,format:format.value,dedupe:dedupe.checked}});
  };
  footer(button('secondary','Cancel',dismiss),button('primary',key==='list'?'Clean list':key==='diff'?'Compare':'Format JSON',go,'arrow-right'));
  first.focus();
}
