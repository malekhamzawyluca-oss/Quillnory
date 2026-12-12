'use strict';
const mark='assets/mark.svg';
const toolHi={calc:'calculator',list:'list-checks',diff:'columns-2',json:'braces'};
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
async function readDocuments(selection, existing=[]) {
  const chosen=Array.from(selection);
  if(chosen.length+existing.length>Evidence.limits.count)throw Error('Choose up to six files at once.');
  const documents=existing.slice();
  for(const file of chosen){
    if(!allowed.test(file.name))throw Error('Choose PDFs, text or code files. Unsupported file: '+file.name);
    const pdf=/\.pdf$/i.test(file.name);
    if(file.size>(pdf?15000000:800000))throw Error('Choose a smaller file. PDFs can be up to 15 MB.');
    const raw=pdf?await readPDF(file):new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    const [doc]=Evidence.validate([{name:file.name,text:raw}]);
    if(!documents.some(d=>d.name===doc.name&&d.text===doc.text))documents.push(doc);
  }
  return Evidence.validate(documents);
}
async function attachFiles(selection,study=false){
  if(!selection.length||!free())return;
  state.reading=true;updateComposer();
  try{
    const files=await readDocuments(selection,state.files);
    if(files.length===state.files.length)toast('Those files are already attached.');
    state.files=files;
    if(study&&!input.value)input.value='Summarize the key ideas and give me three practice questions. Cite the relevant lines.';
    input.focus();
  }catch(e){toast(e instanceof TypeError?'Choose a text PDF or UTF-8 file.':errorText(e))}
  finally{state.reading=false;renderAttachment();resizeInput()}
}
function browse(study=false){
  if(!free())return;
  const node=$('file');node.value='';node.onchange=()=>attachFiles(node.files,study);node.click();
}
function renderAttachment(){
  const files=state.files,box=$('attachment');box.replaceChildren();box.hidden=!files.length;
  if(!files.length)return;
  const single=files.length===1;
  const b=button('','',()=>single?showSource(files[0]):manageFiles(),single?'file-text':'files');
  b.title=single?'Read attached text':'Manage attached files';
  b.append(el('span','',single?files[0].name:files.length+' files'),el('small','',files.reduce((s,f)=>s+f.text.length,0).toLocaleString()+' chars'));
  const close=button('icon',single?'Remove attachment from next message':'Remove attachments from next message',()=>{
    state.files=[];renderAttachment();updateComposer();input.focus();
  },'x');
  box.append(b,button('chip','Find',()=>findSource(files),'search'));
  if(files.length===2)box.append(button('chip','Compare',compareFiles,'file-diff'));
  box.append(button('chip','Run',openRoutines,'workflow'),close);
}
function manageFiles(){
  show('Attached files','wide');
  modal.append(el('p','','These local text copies stay attached for follow-up questions. Removing one only changes future messages.'));
  const grid=el('div','toolsgrid');
  state.files.forEach((file,i)=>{
    const row=el('div','row');
    row.append(option(Evidence.label(i)+' · '+file.name,file.text.length.toLocaleString()+' characters','file-text',()=>showSource(file,null,false,manageFiles)),
      button('icon','Remove '+file.name,()=>{
        state.files.splice(i,1);renderAttachment();updateComposer();
        if(state.files.length)manageFiles();else dismiss();
      },'x'));
    grid.append(row);
  });
  modal.append(grid);
  const add=button('secondary','Add files',()=>{dismiss();browse()},'plus');
  add.disabled=state.files.length>=Evidence.limits.count;
  footer(add,button('secondary','Find in files',()=>findSource(state.files),'search'),button('primary','Done',dismiss));
}
function compareFiles(){
  if(!free()||state.files.length!==2)return;
  const [a,b]=state.files;
  show('Compare files','wide');
  const order=el('div','fileOrder');
  function draw(){
    order.replaceChildren(...state.files.map((f,i)=>option((i?'After':'Before')+' · '+f.name,f.text.split('\n').length+' lines','file-text',()=>showSource(f,null,false,compareFiles))));
  }
  draw();
  modal.append(order);
  const fits=[a,b].every(f=>f.text.length<=50000&&f.text.split('\n').length<=1000);
  modal.append(el('p','desc',fits?'Compare exact lines offline, or prepare a question for your local model.':'These files exceed the line comparison limit of 50,000 characters or 1,000 lines per file. You can ask about relevant excerpts.'));
  const exact=button('primary','Compare lines',async()=>{
    const [before,after]=state.files;
    dismiss();
    await run({tool:'diff',prompt:before.text,other:after.text,files:state.files});
  },'file-diff');
  exact.disabled=!fits;
  footer(button('secondary','Swap',()=>{state.files.reverse();draw();renderAttachment()},'rotate-ccw'),
    button('secondary','Draft question',()=>{
      const request='Compare A (before) and B (after). Show the most important changes and cite the relevant lines from each file.';
      if(!input.value.includes(request))input.value=[input.value,request].filter(Boolean).join('\n\n');
      dismiss();resizeInput();input.focus();
    },'sparkles'),exact);
}
function updateComposer(){
  const busy=state.busy;
  const send=$('send');
  const formula=!state.files.length&&input.value.trimStart().startsWith('=');
  $('formula').hidden=!formula;
  if(formula){
    try{
      const result=calculate(input.value);
      $('formula').textContent='= '+result.answer+'   ·   Enter to keep this result';
      $('formula').classList.remove('error');
    }catch(error){
      $('formula').textContent=error.message;
      $('formula').classList.add('error');
    }
  }
  $('reason').setAttribute('aria-pressed',String(!!state.reasoning&&!formula));
  $('reason').disabled=busy||formula;
  glyph(send,busy?'square':'arrow-up');send.classList.toggle('stop',busy);
  send.disabled=!busy&&(!input.value.trim()||state.reading);
  send.title=busy?'Stop (Esc)':formula?'Calculate (Enter)':'Send (Enter)';send.setAttribute('aria-label',send.title);
  input.placeholder=state.reading?'Opening document…':state.files.length?(state.files.length===1?'Ask about this document…':'Ask about these files…'):busy?'Write a follow-up…':'Ask Quillnory anything…';
  $('attach').disabled=busy||state.reading;$('style').disabled=busy;
  $('temporary').classList.toggle('active',state.temporary);
  $('temporary').setAttribute('aria-pressed',String(state.temporary));
  $('temporary').title=state.temporary?'Leave this temporary chat':'Start a temporary chat';
  $('chatMenu').hidden=!state.chat||state.temporary;
  $('footnote').querySelector('span').textContent=state.temporary?'Temporary · No history or memory':state.chat?'Local AI can make mistakes. Check important details.':'Runs locally on this PC';
  $('intro').textContent=state.temporary?'This chat stays out of your history and skips saved memories.':
      !checking && !state.provider.models.length?'Try a local tool below or open the model menu to set up chat.':'Ask a question, compare files, or turn notes into a checklist.';
  $('view').classList.toggle('writing',input.value.length>130||!!state.files.length);
  suggestRoutine();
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
  const files=Evidence.filesOf(turn);
  if(!files.length)return;
  const lookup=Evidence.references(turn);
  let invalid=0,linked=0;
  const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())if(!walker.currentNode.parentElement.closest('pre,code'))nodes.push(walker.currentNode);
  for(const text of nodes){
    const matches=[...text.data.matchAll(Evidence.pattern())];
    if(!matches.length)continue;
    const fragment=document.createDocumentFragment();let last=0;
    for(const m of matches){
      const anchor=lookup(m[0]);
      fragment.append(text.data.slice(last,m.index));
      if(anchor){
        const file=files[anchor.index];
        const ref=button('cite',anchor.text,()=>showSource(file,anchor.first,turn.partial,undefined,anchor.last));
        ref.title=file.name+' · '+anchor.text;
        fragment.append(ref);linked++;
      }else{
        const warning=el('span','unlinked',m[0]);
        warning.title='This reference was absent from the supplied lines.';
        fragment.append(warning);invalid++;
      }
      last=m.index+m[0].length;
    }
    fragment.append(text.data.slice(last));text.replaceWith(fragment);
  }
  if(!body.id&&turn.state==='done'&&(!linked||invalid)){
    const notice=el('div','notice',invalid?'Some citations could not be matched to the supplied lines.':'This reply has no matching line citations.');
    notice.append(button('chip','Check sources',()=>findSource(files,turn.partial),'search'));
    body.append(notice);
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
  row.dataset.turn=turn.id;
  const files=Evidence.filesOf(turn);
  if(files.length){
    const sources=el('div','attachedSources');
    files.forEach((file,i)=>{
      const ref=button('docref','',()=>showSource(file,null,turn.partial),'file-text');
      ref.title=file.name;
      ref.append(el('span','',(files.length>1?Evidence.label(i)+' · ':'')+file.name));
      sources.append(ref);
    });
    ask.append(sources);
  }
  if(turn.routine){
    const name=el('div','routineName');
    name.append(ico(routineTypes[turn.routine.kind].icon),turn.routine.name);
    ask.append(name);
    if(turn.routine.focus)ask.append(el('div','routineFocus',turn.routine.focus));
  }else if(turn.tool||turn.prompt.length>1100){
    const details=el('details');
    details.append(el('summary','',turn.tool?'View input · '+turn.name:'View full prompt'),document.createTextNode(turn.prompt+(turn.other?'\n\nAfter\n'+turn.other:'')));ask.append(details);
  }else ask.append(document.createTextNode(turn.prompt));
  if(turn.routine)by.append(ico(routineTypes[turn.routine.kind].icon,'badge '+routineTypes[turn.routine.kind].color),
      document.createTextNode(turn.routine.name),el('small','',turn.local?'Local tool':modelLabel(turn.model)));
  else if(turn.tool)by.append(ico(toolHi[turn.tool]),document.createTextNode(turn.name),el('small','','Local tool'));
  else {
    const img=el('img');img.src=mark;img.alt='';
    by.append(img,document.createTextNode('Quillnory'),el('small','',turn.parent?modelLabel(turn.parent)+' · Preset':modelLabel(turn.model)));
  }
  if(turn.reasoning)by.append(el('small','thinkTag','Think'));
  reply.append(by);
  if(live){
    const stream=el('div','prose');stream.id='stream';stream.setAttribute('aria-live','off');
    const label=el('div','wait',turn.reasoning?'Thinking locally…':'Starting local model…');label.id='wait';
    if(turn.reasoning)label.dataset.stage='Thinking locally';
    stream.append(label);reply.append(stream);
  }else if(turn.tool)toolOutput(reply,turn);
  else{
    if(turn.routine&&turn.items)reply.append(resultBoard(turn));
    else if(turn.answer){const body=el('div','prose');renderProse(body,turn);reply.append(body)}
    if(turn.state!=='done'||turn.truncated){
      const message=turn.error||(turn.truncated?'The reply reached the local output limit. Ask Quillnory to continue.':turn.state==='stopped'?'Reply stopped.':'This reply was interrupted when the window closed.');
      reply.append(el('div','notice'+(turn.error?' alert':''),message));
    }
    if(turn.partial)reply.append(el('div','notice','Used selected excerpts. Open a reference to check the original text.'));
  }
  if(!live){
    const actions=el('div','actions');
    if(turn.answer)actions.append(button('icon','Copy answer',()=>copy(turn.answer),'copy'));
    if(turn.answer&&!turn.local&&files.length&&(turn.items?.length||reply.querySelector('.prose .cite'))){
      actions.append(button('chip','Copy with quotes',()=>quotePreview(turn,reply),'quote'));
    }
    if(turn.routine){
      actions.append(button('chip','Use again',()=>openRoutine(turn.routine,{fresh:true}),'repeat-2'));
      actions.append(button('chip',turn.state==='done'?'Edit inputs':'Retry',()=>openRoutine(turn.routine,{turn}),'square-pen'));
      if(!state.temporary&&!turn.local)actions.append(button('chip','Save routine',()=>editRoutine(turn.routine),'bookmark'));
    }else if(turn.tool){
      actions.append(button('chip','Edit input',()=>toolForm(turn.tool,turn),'square-pen'));
      if(!turn.invalid&&turn.answer)actions.append(button('chip','Add to draft',()=>appendResult(turn.answer),'corner-down-left'));
    }
    else {
      const retry=reasoning=>{if(free())run({prompt:turn.prompt,files:Evidence.filesOf(turn),literal:true,retryOf:turn.id,reasoning})};
      actions.append(button('icon','Retry in this chat',()=>retry(state.reasoning),'refresh-cw'));
      if(!turn.reasoning && state.provider.models.some(m=>m.name===state.settings.model&&m.thinking)){
        actions.append(button('chip','Think again',()=>retry(true),'lightbulb'));
      }
      if(!state.temporary)actions.append(button('chip','Teach Quillnory',()=>editRule({},false,turn),'layers'));
    }
    if(turn.used?.length)actions.append(button('chip',turn.used.length+' matched',()=>memoryList(turn.used),'check'));
    if(turn.ms!=null){
      const stats=el('span','stats',turn.tool||turn.local?(turn.ms<1?'<1 ms':Math.round(turn.ms)+' ms'):(turn.ms/1000).toFixed(2)+' s'+(turn.speed?'  ·  '+turn.speed+' tok/s':''));
      if(turn.first!=null)stats.title='First text in '+(turn.first/1000).toFixed(2)+' s · '+turn.tokens+' output tokens';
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
      older.id='older';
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
  if(!state.files.length&&prompt.startsWith('=')){
    try{calculate(prompt)}catch(error){return report(error)}
    return run({tool:'calc',prompt,fromInput:true});
  }
  if(!literal&&!state.temporary&&!state.files.length&&/^(remember|correction)\b/i.test(prompt)){
    const proposed=await api.instruction(prompt);
    if(proposed){editRule(proposed,true);return}
  }
  if(!state.provider.models.some(m=>m.name===state.settings.model)){
    await refresh(true);
    if(!state.provider.models.some(m=>m.name===state.settings.model)){models($('modelBtn'));return}
  }
  await run({prompt,files:state.files,literal,fromInput:true});
}
async function run(payload){
  if(state.busy)return;
  const old=input.value;
  const draftKey=state.chat?.id||'';
  state.busy=true;scrollLock=false;
  if(payload.fromInput)input.value='';
  resizeInput();
  try{
    const response=await api.send({id:state.chat?.id,temporary:state.temporary,reasoning:state.reasoning,...payload});
    if(!state.temporary)drafts.delete(draftKey);
    const lock=scrollLock,top=scroller.scrollTop;
    state.chat=response.chat;state.recent=response.recent;state.boards=response.boards;
    if(state.chat.turns.at(-1).state==='error')refresh(false);
    paint();
    if(lock){scroller.scrollTop=top;scrollLock=true}
    else if(payload.routine)focusTurn(state.chat.turns.at(-1).id);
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
      if(label)label.textContent=(label.dataset.stage||'Waiting for local model')+' · '+Math.floor((performance.now()-start)/1000)+' s';
      else clearInterval(waiting);
    },1000);
  }else if(event.kind==='stage'){
    const status=$('wait');
    if(status)status.textContent=status.dataset.stage=event.label;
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
$('temporary').onclick=()=>newChat(!state.temporary);
$('collapse').onclick=$('expand').onclick=toggleSide;
$('modelBtn').onclick=()=>models($('modelBtn'));
$('status').onclick=()=>models($('status'));
$('chatMenu').onclick=()=>chatOptions(state.chat,$('chatMenu'));
$('reason').onclick=()=>{
  state.reasoning=!state.reasoning;updateComposer();input.focus();
  toast(state.reasoning?'Think is on for this chat. Replies can take longer.':'Standard replies restored.');
};
$('style').onclick=()=>{
  const styles=[['Balanced','Clear and practical','sliders-horizontal'],['Brief','Short and direct','align-left'],['Detailed','More depth and examples','book-open']];
  popup($('style'),styles.map(([name,desc,icon])=>option(name,desc,icon,()=>savePrefs({style:name}),state.settings.style===name)),'up');
};
$('study').onclick=()=>openRoutine(state.provider.models.length?starters.cards:starters.pairs);
$('actionList').onclick=()=>openRoutine(state.provider.models.length?starters.tasks:starters.marked);
$('attach').onclick=()=>browse();
$('cleanList').onclick=()=>toolForm('list');
function reviewCode(){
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
    const action={n:()=>newChat(),k:searchChats,b:toggleSide,m:()=>memoryList(),j:openRoutines,'/':quickActions}[e.key.toLowerCase()];
    if(action){e.preventDefault();action()}
  }
});
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{
  e.preventDefault();if(!modal.open&&e.dataTransfer.files.length)attachFiles(e.dataTransfer.files);
});
(async()=>{
  const init=await api.initial();Object.assign(state,init);setTheme();paint();input.focus();
  await refresh();
  setInterval(()=>{if(!state.busy&&!document.hidden)refresh(false)},30000);
})();
