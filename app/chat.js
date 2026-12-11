'use strict';
const mark='assets/mark.svg';
const toolHi={list:'list-checks',diff:'columns-2',json:'braces'};
const allowed=/\.(pdf|txt|md|csv|tsv|log|py|js|jsx|ts|tsx|rs|go|java|cpp|cs|c|h|json|css|html|lua|luau|xml|yaml|yml|sql|toml)$/i;
async function readPDF(file){
  const pdfjs=await import('./assets/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('./assets/pdf.worker.mjs',location.href).href;
  const job=pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,
    useWasm:false,useSystemFonts:true,disableFontFace:true,disableAutoFetch:true,disableStream:true,
    cMapUrl:new URL('./assets/cmaps/',location.href).href,cMapPacked:true,
    standardFontDataUrl:new URL('./assets/standard_fonts/',location.href).href});
  try{
    const pdf=await job.promise;
    if(pdf.numPages>100)throw Error('Use a PDF with up to 100 pages.');
    let text='';
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i),parts=await page.getTextContent();
      const body=parts.items.map(item=>(item.str||'')+(item.hasEOL?'\n':' ')).join('').trim();
      if(body)text+='Page '+i+'\n'+body+'\n';
      page.cleanup();
      if(text.length>180000)throw Error('Choose a shorter PDF, up to 180,000 characters.');
    }
    if(!text)throw Error('This PDF has no readable text. Scanned pages need OCR first.');
    return text;
  }finally{await job.destroy()}
}
async function attachFile(file,study=false){
  if(!file||!free())return;
  if(!allowed.test(file.name))return toast('Choose a PDF, plain text, or source code file.');
  if(file.size>(/\.pdf$/i.test(file.name)?15000000:800000))return toast('Choose a smaller file. PDFs can be up to 15 MB.');
  state.reading=true;updateComposer();
  try{
    const raw=/\.pdf$/i.test(file.name)?await readPDF(file):new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if(raw.length>180000||!raw.trim()||raw.includes('\x00'))throw Error('Use a readable document with 1–180,000 characters.');
    if(/-----BEGIN [\w ]*PRIVATE KEY-----/.test(raw))throw Error('Remove any private keys from your document first.');
    const text=raw.replace(/\r\n?/g,'\n');
    if(text.length>180000)throw Error('Choose a shorter document.');
    state.file={name:file.name,text};
    if(study&&!input.value)input.value='Summarize the key ideas and give me three practice questions. Cite the relevant lines.';
    input.focus();
  }catch(e){toast(e instanceof TypeError?'The file could not be read. Choose a text PDF or UTF-8 file.':errorText(e))}
  finally{state.reading=false;renderAttachment();resizeInput()}
}
function browse(study=false){
  if(!free())return;
  const node=$('file');node.value='';node.onchange=()=>attachFile(node.files[0],study);node.click();
}
function renderAttachment(){
  const box=$('attachment');box.replaceChildren();box.hidden=!state.file;
  if(!state.file)return;
  const b=button('','',()=>showSource(state.file),'file-text');b.title='Read attached text';
  b.append(el('span','',state.file.name),el('small','',state.file.text.length.toLocaleString()+' chars'));
  const close=button('icon','Remove attachment from next message',()=>{state.file=null;renderAttachment();updateComposer();input.focus()},'x');
  box.append(b,button('chip','Find',()=>findSource(state.file),'search'),close);
}
function updateComposer(){
  const busy=state.busy;
  const send=$('send');
  glyph(send,busy?'square':'arrow-up');send.classList.toggle('stop',busy);
  send.disabled=!busy&&(!input.value.trim()||state.reading);
  send.title=busy?'Stop (Esc)':'Send (Enter)';send.setAttribute('aria-label',send.title);
  input.placeholder=state.reading?'Opening document…':state.file?'Ask about this document…':busy?'Write a follow-up…':'Ask Quillnory anything…';
  $('attach').disabled=busy||state.reading;$('style').disabled=busy;
  $('temporary').classList.toggle('active',state.temporary);
  $('temporary').setAttribute('aria-pressed',String(state.temporary));
  $('temporary').title=state.temporary?'Leave this temporary chat':'Start a temporary chat';
  $('chatMenu').hidden=!state.chat||state.temporary;
  $('footnote').querySelector('span').textContent=state.temporary?'Temporary · No history or memory':state.chat?'Local AI can make mistakes. Check important details.':'Runs locally on this PC';
  $('intro').textContent=state.temporary?'This chat stays out of your history and skips saved memories.':
      !checking && state.provider.online===false?'Ollama is offline. Your local tools are ready.':'Ask a question, explore a file, or try a local tool.';
  $('view').classList.toggle('writing',input.value.length>130||!!state.file);
}
function resizeInput(){
  input.style.height='auto';input.style.height=(input.scrollHeight+2)+'px';
  updateMemory();updateComposer();
}
async function copy(value){await api.copy(value);toast('Copied to clipboard.')}
function renderProse(body,turn){
  body.innerHTML=md.render(turn.answer);
  for(const pre of body.querySelectorAll('pre')){
    const code=pre.querySelector('code');if(!code)continue;
    pre.prepend(button('copycode','Copy code',()=>copy(code.textContent),'copy'));
  }
  if(!turn.file)return;
  const valid=new Set(turn.lines);
  const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())if(!walker.currentNode.parentElement.closest('pre,code'))nodes.push(walker.currentNode);
  for(const text of nodes){
    const matches=[...text.data.matchAll(/\[L(\d+)(?:\s*[-–]\s*L?(\d+))?\]/gi)];
    if(!matches.length)continue;
    const fragment=document.createDocumentFragment();let last=0;
    for(const m of matches){
      const line=Number(m[1]);
      if(!valid.has(line)||(m[2]&&!valid.has(Number(m[2]))))continue;
      fragment.append(text.data.slice(last,m.index));
      const ref=button('cite',m[0].slice(1,-1),()=>showSource(turn.file,line,turn.partial));
      ref.title='Open line '+line+' in '+turn.file.name;
      fragment.append(ref);last=m.index+m[0].length;
    }
    fragment.append(text.data.slice(last));text.replaceWith(fragment);
  }
}
function toolOutput(reply,turn){
  reply.append(el('small',turn.invalid?'danger':'',turn.note));
  const output=el('div','output '+(turn.tool==='list'?'':'mono ')+turn.tool);
  if(turn.tool==='diff')for(const line of turn.answer.split('\n'))output.append(el('span',line.startsWith('+')?'added':line.startsWith('−')?'removed':'',line));
  else output.textContent=turn.answer;
  reply.append(output);
}
function turnView(turn,live=false){
  const row=el('article','turn'),ask=el('div','ask'),reply=el('div','reply'),by=el('div','by');
  if(turn.file){
    const ref=button('docref','',()=>showSource(turn.file,null,turn.partial),'file-text');ref.append(el('span','',turn.file.name));ask.append(ref);
  }
  if(turn.tool||turn.prompt.length>1100){
    const details=el('details');
    details.append(el('summary','',turn.tool?'View input · '+turn.name:'View full prompt'),document.createTextNode(turn.prompt+(turn.other?'\n\nAfter\n'+turn.other:'')));ask.append(details);
  }else ask.append(document.createTextNode(turn.prompt));
  if(turn.tool)by.append(ico(toolHi[turn.tool]),document.createTextNode(turn.name),el('small','','Local tool'));
  else {
    const img=el('img');img.src=mark;img.alt='';
    by.append(img,document.createTextNode('Quillnory'),el('small','',turn.parent?modelLabel(turn.parent)+' · Preset':modelLabel(turn.model)));
  }
  reply.append(by);
  if(live){
    const stream=el('div','prose');stream.id='stream';stream.setAttribute('aria-live','off');
    const label=el('div','wait','Starting local model…');label.id='wait';
    stream.append(label);reply.append(stream);
  }else if(turn.tool)toolOutput(reply,turn);
  else{
    if(turn.answer){const body=el('div','prose');renderProse(body,turn);reply.append(body)}
    if(turn.state!=='done'||turn.truncated){
      const message=turn.error||(turn.truncated?'The reply reached the local output limit. Ask Quillnory to continue.':turn.state==='stopped'?'Reply stopped.':'This reply was interrupted when the window closed.');
      reply.append(el('div','notice'+(turn.error?' alert':''),message));
    }
    if(turn.partial)reply.append(el('div','notice','Used excerpts from the file. Open a citation to check the original text.'));
  }
  if(!live){
    const actions=el('div','actions');
    if(turn.answer)actions.append(button('icon','Copy answer',()=>copy(turn.answer),'copy'));
    if(turn.tool)actions.append(button('chip','Edit input',()=>toolForm(turn.tool,turn),'square-pen'));
    else {
      actions.append(button('icon','Retry in this chat',()=>{if(free())run({prompt:turn.prompt,file:turn.file,literal:true})},'refresh-cw'));
      if(!state.temporary)actions.append(button('chip','Teach Quillnory',()=>editRule({},false,turn),'layers'));
      if(turn.used?.length)actions.append(button('chip',turn.used.length+' matched',()=>memoryList(turn.used),'check'));
    }
    if(turn.ms!=null){
      const stats=el('span','stats',turn.tool?(turn.ms<1?'<1 ms':Math.round(turn.ms)+' ms'):(turn.ms/1000).toFixed(2)+' s'+(turn.speed?'  ·  '+turn.speed+' tok/s':''));
      if(!turn.tool)stats.title='First text in '+(turn.first/1000).toFixed(2)+' s · '+turn.tokens+' output tokens';
      actions.append(stats);
    }
    reply.append(actions);
  }
  row.append(ask,reply);return row;
}
function bottom(){scroller.scrollTop=scroller.scrollHeight;$('jump').hidden=true;scrollLock=false}
function paint(live=false){
  const chat=state.chat;
  $('view').classList.toggle('home',!chat);scroller.hidden=!chat;
  const messages=$('messages');messages.replaceChildren();
  if(chat){
    const turns=chat.turns;
    const start=Math.max(0,turns.length-40);
    if(start){
      const older=button('secondary','Show '+start+' earlier messages',()=>{
        const fragment=document.createDocumentFragment();
        turns.slice(0,start).forEach(t=>fragment.append(turnView(t)));
        older.replaceWith(fragment);
      });
      messages.append(older);
    }
    turns.slice(start).forEach((turn,index)=>messages.append(turnView(turn,live&&index+start===turns.length-1)));
  }
  history();renderAttachment();resizeInput();bottom();
}
async function submit(literal=false){
  if(state.busy){await api.stop();return}
  if(state.reading)return;
  const prompt=input.value.trim();
  if(!prompt)return;
  if(!literal&&!state.temporary&&!state.file&&/^(remember|correction)\b/i.test(prompt)){
    const proposed=await api.instruction(prompt);
    if(proposed){editRule(proposed,true);return}
  }
  if(!state.provider.models.some(m=>m.name===state.settings.model)){
    await refresh(true);
    if(!state.provider.models.some(m=>m.name===state.settings.model)){models($('modelBtn'));return}
  }
  await run({prompt,file:state.file,literal,fromInput:true});
}
async function run(payload){
  if(state.busy)return;
  const old=input.value;
  state.busy=true;scrollLock=false;
  if(payload.fromInput)input.value='';
  resizeInput();
  try{
    const response=await api.send({id:state.chat?.id,temporary:state.temporary,...payload});
    const lock=scrollLock,top=scroller.scrollTop;
    state.chat=response.chat;state.recent=response.recent;
    if(state.chat.turns.at(-1).state==='error')refresh(false);
    paint();
    if(lock){scroller.scrollTop=top;scrollLock=true}
  }catch(e){
    if(payload.fromInput&&!input.value)input.value=old;
    report(e);
  }finally{
    clearInterval(waiting);state.busy=false;resizeInput();if(!modal.open)input.focus();
  }
}
let renderPending=false;
api.listen(event=>{
  if(event.kind==='begin'){
    state.chat=event.chat;state.recent=event.recent;paint(true);
    const start=performance.now();
    waiting=setInterval(()=>{
      const label=$('wait');
      if(label)label.textContent='Waiting for local model · '+Math.floor((performance.now()-start)/1000)+' s';
      else clearInterval(waiting);
    },1000);
  }else if(event.kind==='token'){
    const turn=state.chat.turns.at(-1);
    turn.answer+=event.chunk;
    if(!renderPending){
      renderPending=true;
      requestAnimationFrame(()=>{
        renderPending=false;const stream=$('stream');if(!stream)return;
        renderProse(stream,turn);if(!scrollLock)bottom();
      });
    }
  }else if(event.kind==='size'){
    glyph($('max'),event.max?'copy':'square');$('max').title=event.max?'Restore':'Maximize';
  }
});
function toggleSide(){document.body.classList.toggle('compact')}
$('new').onclick=()=>newChat();
$('search').onclick=searchChats;
$('tools').onclick=$('quickTools').onclick=tools;
$('memories').onclick=()=>memoryList();
$('useMemory').onclick=()=>memoryList(state.matched);
$('settings').onclick=preferences;
$('temporary').onclick=()=>{
  if(state.temporary&&state.chat)confirmAction('Leave temporary chat?','This conversation will disappear when you leave.','Leave chat',()=>newChat(false));
  else newChat(!state.temporary);
};
$('collapse').onclick=$('expand').onclick=toggleSide;
$('modelBtn').onclick=()=>models($('modelBtn'));
$('status').onclick=()=>models($('status'));
$('chatMenu').onclick=()=>chatOptions(state.chat,$('chatMenu'));
$('style').onclick=()=>{
  const styles=[['Balanced','Clear and practical','sliders-horizontal'],['Brief','Short and direct','align-left'],['Detailed','More depth and examples','book-open']];
  popup($('style'),styles.map(([name,desc,icon])=>option(name,desc,icon,()=>savePrefs({style:name}),state.settings.style===name)),'up');
};
$('study').onclick=()=>browse(true);
$('attach').onclick=()=>browse();
$('cleanList').onclick=()=>toolForm('list');
$('code').onclick=()=>{
  if(!input.value)input.value='Review this code for bugs. Explain the most important fix and show a corrected snippet.\n\n';
  resizeInput();input.focus();input.setSelectionRange(input.value.length,input.value.length);
};
$('send').onclick=()=>submit();
input.oninput=resizeInput;
input.onkeydown=e=>{
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!state.busy)submit()}
};
scroller.onscroll=()=>{scrollLock=scroller.scrollHeight-scroller.clientHeight-scroller.scrollTop>82;$('jump').hidden=!scrollLock};
$('jump').onclick=bottom;
for(const name of ['min','max','close'])$(name).onclick=()=>api.window(name);
document.addEventListener('keydown',e=>{
  if(modal.open)return;
  if(e.key==='Escape'){
    if(!pop.hidden)hideMenu();else if(state.busy)api.stop();else input.focus();
  }
  if(e.ctrlKey&&!e.altKey){
    const action={n:()=>newChat(),k:searchChats,b:toggleSide,m:()=>memoryList()}[e.key.toLowerCase()];
    if(action){e.preventDefault();action()}
  }
});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{
  e.preventDefault();if(!modal.open&&e.dataTransfer.files.length)attachFile(e.dataTransfer.files[0]);
});
(async()=>{
  const init=await api.initial();Object.assign(state,init);setTheme();paint();input.focus();
  await refresh();
  setInterval(()=>{if(!state.busy&&!document.hidden)refresh(false)},30000);
})();
