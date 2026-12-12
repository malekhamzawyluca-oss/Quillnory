'use strict';

const routineTypes={
  tasks:{name:'Action list',desc:'Pull out tasks, owners and deadlines.',icon:'list-todo',color:'lilac',action:'Create checklist'},
  cards:{name:'Study cards',desc:'Practice questions with answers you can reveal.',icon:'graduation-cap',color:'sky',action:'Make cards'},
  brief:{name:'Source brief',desc:'Collect key points with links to the original lines.',icon:'scan-text',color:'mint',action:'Write brief'},
  pairs:{name:'Import study cards',desc:'Turn question and answer pairs into practice cards.',icon:'book-copy',color:'sky',action:'Import cards'},
  marked:{name:'Find marked tasks',desc:'Collect TODO lines and checkboxes without a model.',icon:'clipboard-check',color:'amber',action:'Find tasks'}
};
const starters=Object.fromEntries(Object.entries(routineTypes).map(([kind,spec])=>[kind,{name:spec.name,kind,focus:'',limit:6}]));
const noteSample={
  pairs:'What is the nearest star to Earth? :: The Sun\nWhat is the largest planet in our solar system? :: Jupiter\nWhat is the name of our galaxy? :: The Milky Way',
  tasks:'Science fair planning\nRae will print the signs by Tuesday.\nLeo will test the projector on Wednesday.\nNoor will set up the tables by 9 am on Friday.',
  cards:'A solar eclipse happens when the Moon passes between Earth and the Sun.\nA lunar eclipse happens when Earth passes between the Sun and the Moon.\nThe darkest part of a shadow is called the umbra.',
  brief:'Science fair update\nThe fair moved from the hall to the library.\nDoors open at 9 am on Friday.\nEach team has five minutes to present.\nThe library provides tables and chairs.',
  marked:'Science fair planning\n- [x] Book the library\nTODO: Print the signs by Tuesday\n- [ ] Test the projector on Wednesday\nACTION: Set up the tables by Friday'
};
const routineBadge=kind=>ico(routineTypes[kind].icon,'badge '+routineTypes[kind].color);

function focusTurn(id){
  const find=()=>Array.from($('messages').querySelectorAll('.turn')).find(t=>t.dataset.turn===id);
  if(!find())$('older')?.click();
  const row=find();
  if(row)row.querySelector('.reply').scrollIntoView({block:'start'});
}
function renderResume(){
  const area=$('resume');
  area.replaceChildren();area.hidden=true;
  if(state.temporary||state.chat)return;
  const draft=drafts.get('');
  if(draft){
    const restore=button('chip','Resume unsent draft',()=>{
      if(input.value.trim()||state.files.length)return toast('Clear this draft before restoring another.');
      input.value=draft.text;state.files=draft.files.slice();
      drafts.delete('');paint();input.focus();
    },'pencil');
    area.append(restore,button('icon','Discard unsent draft',()=>{drafts.delete('');renderResume()},'x'));
    area.hidden=false;
    return;
  }
  const entry=state.boards?.find(b=>b.done<b.total);
  if(!entry)return;
  const resume=button('chip','',()=>openChat(entry.chat,entry.turn),routineTypes[entry.kind].icon);
  resume.append(el('span','','Resume · '+(entry.kind==='marked'?'Task list':entry.name)),el('small','',(entry.total-entry.done)+' left'));
  resume.title=entry.title;
  area.append(resume,el('span','divider'),button('chip','Lists & cards',openBoards,'chevron-right'));
  area.hidden=false;
}
function suggestRoutine(){
  const box=$('suggestRoutine'),draft=input.value.trim();
  box.hidden=true;
  if(!draft||state.busy||state.reading||draft.startsWith('='))return;
  const [first,...rest]=draft.split('\n');
  let kind;
  if(/^(?:(?:[-*+]|\d+[.)])\s*)?(?:\[[ x]\]\s+|(?:TODO|ACTION|FIXME)\s*[:–-])/i.test(first)){
    kind='marked';
  }else if(first.includes(' :: ')&&rest.some(line=>line.includes(' :: '))){
    kind='pairs';
  }else if((state.files.length||rest.join('').trim())&&first.length<=160&&state.provider.models.length){
    if(/\b(?:action list|checklist|to-do list|action items|tasks)\b/i.test(first))kind='tasks';
    else if(/\b(?:flash\s?cards|study cards|quiz me)\b/i.test(first))kind='cards';
    else if(/\b(?:summari[zs]e|source brief|key points|summary)\b/i.test(first))kind='brief';
  }
  if(!kind)return;
  const starter=starters[kind],local=kind==='pairs'||kind==='marked';
  const label=kind==='pairs'?'Practice these cards':kind==='marked'?'Make a checklist offline':'Open as '+starter.name.toLowerCase();
  const launch=button('chip',label,()=>{
    if(local){openRoutine(starter);return}
    const text=rest.join('\n').trim();
    const files=[...(text?[{name:'Pasted notes',text}]:[]),...state.files];
    openRoutine({...starter,focus:first},{turn:{files},draftFromComposer:input.value});
  },routineTypes[kind].icon);
  box.replaceChildren(launch);box.hidden=false;
}
function openBoards(){
  if(!free()||state.temporary)return;
  show('Lists & cards','wide',openRoutines);
  const tabs=el('div','boardTabs'),rows=el('div','boardShelf scroll');
  let completed=false;
  function draw(){
    tabs.replaceChildren();rows.replaceChildren();
    for(const done of [false,true]){
      const matches=state.boards.filter(r=>(r.done===r.total)===done);
      const tab=button('chip',(done?'Completed':'In progress')+'  ·  '+matches.length,()=>{completed=done;draw()});
      tab.setAttribute('aria-pressed',String(completed===done));
      tabs.append(tab);
      if(done!==completed)continue;
      for(const entry of matches){
        const detail=entry.name+'  ·  '+entry.done+' / '+entry.total+(['cards','pairs'].includes(entry.kind)?' learned':' done');
        const item=option(entry.title,detail,null,()=>openChat(entry.chat,entry.turn));
        item.prepend(routineBadge(entry.kind));item.append(ico('chevron-right'));rows.append(item);
      }
    }
    if(!rows.childElementCount)rows.append(el('div','empty',completed?'Completed lists and study sets will appear here.':'No unfinished lists or study cards.'));
  }
  draw();modal.append(tabs,rows);
  footer(button('primary','Open routines',openRoutines,'workflow'));
}

async function openRoutines(){
  if(!free())return;
  const saved=await api.routines();
  show('Routines','wide routines');
  if(!state.temporary&&state.boards.length){
    const shelf=button('chip','Lists & cards',openBoards,'list-checks');
    modal.querySelector('.heading .icon:last-child').before(shelf);
  }
  modal.append(el('p','','Turn notes or files into a result you can edit, check against the source and use again.'));
  if(saved.length){
    modal.append(el('h3','groupLabel','Saved on this PC'));
    const list=el('div','routineSaved scroll');
    for(const routine of saved){
      const row=el('div','row');
      const choice=option(routine.name,routineTypes[routine.kind].name,null,()=>openRoutine(routine));
      choice.prepend(routineBadge(routine.kind));
      row.append(choice,button('icon','Edit '+routine.name,()=>editRoutine(routine),'pencil'),
        button('icon','Remove '+routine.name,()=>{
          show('Remove routine?');
          modal.append(el('p','','Remove “'+routine.name+'”? Results in your chats will stay available.'));
          footer(button('secondary','Cancel',openRoutines),button('destroy','Remove routine',async()=>{
            await api.deleteRoutine(routine.id);openRoutines();
          }));
        },'trash-2'));
      list.append(row);
    }
    modal.append(list,el('h3','groupLabel','Starters'));
  }
  const grid=el('div','routineGrid');
  for(const [kind,entry] of Object.entries(routineTypes)){
    if(kind==='pairs')continue;
    const b=button('startRoutine','',()=>openRoutine(starters[kind]));
    const top=el('div','row');top.append(routineBadge(kind),el('span','spacer'),ico('arrow-up-right'));
    b.append(top,el('strong','',entry.name),el('small','',entry.desc));
    grid.append(b);
  }
  modal.append(grid);
  footer(button('secondary','Done',dismiss),button('primary','New routine',()=>editRoutine(),'plus'));
}
function editRoutine(item={}){
  const editing=!!item.id;
  show(editing?'Edit routine':'Save a routine','wide',openRoutines);
  modal.append(el('p','','Save the instructions and output format on this PC. Supply fresh notes each time you run it.'));
  const name=textBox('routineName',item.name||'',false,'e.g. Weekly club recap');name.maxLength=60;
  field(modal,'Routine name',name);
  const kind=selectBox('routineKind',Object.fromEntries(Object.entries(routineTypes).map(([id,v])=>[id,v.name])),item.kind||'tasks');
  field(modal,'Result',kind);
  const extra=el('div');
  const focus=textBox('routineFocus',item.focus||'',true,'e.g. Include deadlines and group tasks by owner.');
  focus.maxLength=600;focus.rows=3;
  field(extra,'Instructions (optional)',focus);
  const limit=numberControl(item.limit);
  field(extra,'Maximum items',limit);
  modal.append(extra);
  kind.onchange=()=>{extra.hidden=kind.value==='marked'};kind.onchange();
  footer(button('secondary','Cancel',dismiss),button('primary',editing?'Save changes':'Save routine',async()=>{
    if(!name.value.trim())return report('Give your routine a name.');
    await api.saveRoutine({id:item.id,name:name.value.trim(),kind:kind.value,focus:focus.value,limit:Number(limit.value)});
    await openRoutines();
  },'check'));
  name.select();
}
function numberControl(limit=6){
  return selectBox('itemLimit',Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,String(i+1)])),limit);
}

function openRoutine(routine,{turn=null,fresh=false,draftFromComposer=''}={}){
  if(!free())return;
  const kind=routine.kind, spec=routineTypes[kind],local=['marked','pairs'].includes(kind);
  const original=!fresh&&!turn?input.value:'';
  const prior=turn?Evidence.filesOf(turn):fresh?[]:state.files;
  let docs=prior.filter(f=>f.name!=='Pasted notes');
  const pasted=[...prior.filter(f=>f.name==='Pasted notes').map(f=>f.text),original].filter(Boolean).join('\n\n');
  const notes=textBox('routineNotes',pasted,true,kind==='pairs'?'Question :: Answer\nOne card per line…':local?'TODO: Print the signs\n- [ ] Test the projector':'Paste notes here, attach files, or use both…');
  notes.rows=5;notes.maxLength=Evidence.limits.perFile;
  const focus=textBox('runFocus',routine.focus||'',true,'Optional focus, e.g. only include items due this week');
  focus.maxLength=600;focus.rows=2;
  const limit=numberControl(routine.limit);
  const picker=el('input');picker.type='file';picker.multiple=true;picker.accept=$('file').accept;picker.hidden=true;
  let reading=false;
  let form;
  function render(){
    show(routine.name,'wide runForm',openRoutines);
    form=el('div','routineForm');
    const intro=el('div','runIntro');
    intro.append(routineBadge(kind),el('span','',kind==='pairs'?'Type one card per line. Separate the question and answer with :: or a tab. This works offline.':local?'Looks for lines starting with TODO, ACTION, FIXME or a checkbox. Runs without a model.':spec.desc+' Each item needs an exact quote.'));
    form.append(intro);
    const label=el('div','row');
    const title=el('label','','Source notes');title.htmlFor=notes.id;
    const sample=button('chip','Try example',()=>{
      notes.value=noteSample[kind];update();notes.focus();
    },'lightbulb');
    label.append(title,el('span','spacer'),sample);
    const attached=el('div','workFiles');
    const pick=button('secondary','Add files',()=>{picker.value='';picker.click()},'paperclip');
    const count=el('small','inputTotal');
    const controls=el('div','row');controls.append(pick,count);
    form.append(label,notes,attached,controls,picker);
    const options=el('details','advanced');
    const summary=el('summary');
    options.append(summary);
    const box=el('div','split'),l=el('div'),r=el('div');
    field(l,'Focus (optional)',focus);field(r,'Item limit',limit);
    box.append(l,r);options.append(box);
    if(!local)form.append(options);
    if(routine.focus)options.open=true;
    const info=el('div','runMeta');
    const status=el('span');
    const reconnect=button('chip','Check connection',async()=>{
      reconnect.disabled=true;
      await refresh(true);
      if(form.isConnected){reconnect.disabled=false;update()}
    },'refresh-cw');
    info.append(status,reconnect);
    form.append(info);
    modal.append(form);
    const go=button('primary',spec.action,execute,'play');
    const cancel=button('secondary','Cancel',dismiss);
    const alternate=button('secondary',kind==='cards'?'Import pairs':'Use marked tasks',()=>{
      openRoutine(kind==='cards'?starters.pairs:starters.marked,{turn:{files:gather()}});
    },kind==='cards'?'book-copy':'clipboard-check');
    footer(cancel,alternate,go);
    function gather(){
      return Evidence.validate([...(notes.value.trim()?[{name:'Pasted notes',text:notes.value}]:[]),...docs]);
    }
    function update(){
      const online=state.provider.models.some(m=>m.name===state.settings.model);
      const chars=docs.reduce((s,f)=>s+f.text.length,notes.value.length);
      count.textContent=reading?'Opening files…':chars.toLocaleString()+' characters';
      sample.hidden=!!(notes.value.trim()||docs.length);
      pick.disabled=reading||docs.length+(notes.value.trim()?1:0)>=Evidence.limits.count;
      alternate.hidden=kind!=='cards'&&(kind!=='tasks'||online);
      alternate.disabled=reading;
      reconnect.hidden=local||online;
      const mode=local?'Local tool':online?modelLabel(state.settings.model):'Select a local model in the top bar to run this.';
      status.textContent=mode+(local||online?(state.temporary?'  ·  Temporary':'  ·  Saved in this chat'):'');
      go.disabled=reading||(!local&&!online)||(!notes.value.trim()&&!docs.length);
      summary.textContent='Instructions  ·  Up to '+limit.value+' items'+(focus.value.trim()?'  ·  Custom focus':'');
      attached.replaceChildren();
      docs.forEach((file,i)=>{
        const row=el('div','row');
        const view=button('chip','',()=>showSource(file,null,false,render),'file-text');
        view.append(el('span','',file.name));view.title=file.name;
        const remove=button('icon','Remove '+file.name,()=>{docs.splice(i,1);update()},'x');
        remove.disabled=view.disabled=reading;
        row.append(view,remove);attached.append(row);
      });
    }
    async function add(files){
      if(reading||!files.length)return;
      reading=true;update();
      const current=form;
      try{
        const result=await readDocuments(files,docs);
        if(!current.isConnected)return;
        if(result.length+(notes.value.trim()?1:0)>Evidence.limits.count)throw Error('Notes and files can use up to six source slots.');
        docs=result;
      }catch(e){if(current.isConnected)report(e)}
      finally{reading=false;if(current.isConnected)update()}
    }
    async function execute(){
      if(go.disabled||state.busy)return;
      const files=gather();
      const spec={name:routine.name,kind,focus:local?'':focus.value.trim(),limit:Number(limit.value)};
      go.disabled=true;
      dismiss();
      if((original&&input.value===original&&notes.value===pasted)||(draftFromComposer&&draftFromComposer===input.value)){input.value='';resizeInput()}
      state.files=files;
      renderAttachment();
      await run({prompt:spec.name,routine:spec,files});
    }
    picker.onchange=()=>add(picker.files);
    form.ondragover=e=>e.preventDefault();
    form.ondrop=e=>{e.preventDefault();e.stopPropagation();add(e.dataTransfer.files)};
    notes.oninput=focus.oninput=limit.onchange=update;
    update();notes.focus();
  }
  render();
}

function resultBoard(turn) {
  const list=el('div','board'),kind=turn.routine.kind,files=Evidence.filesOf(turn);
  const cards=kind==='cards'||kind==='pairs',checklist=kind==='tasks'||kind==='marked';
  const lookup=Evidence.references(turn);
  const chatId=state.chat.id;
  let pending=false;
  async function update(index,action,fields={}){
    if(pending||!free())return false;
    pending=true;
    try{
      const response=await api.updateItem(chatId,turn.id,{index,action,...fields});
      if(state.chat?.id!==chatId)return false;
      Object.assign(turn,response.turn);
      state.recent=response.recent;state.boards=response.boards;
      history();draw();return true;
    }finally{pending=false}
  }
  function edit(index){
    const item=turn.items[index];
    show(cards?'Edit study card':checklist?'Edit task':'Edit point','wide');
    const title=textBox('itemTitle',item.title,true);title.rows=2;title.maxLength=1500;
    const detail=textBox('itemDetail',item.detail,true);detail.rows=3;detail.maxLength=900;
    field(modal,cards?'Question':checklist?'Task':'Title',title);
    field(modal,cards?'Answer':'Details',detail);
    modal.append(el('p','desc','The original quote and source will stay attached.'));
    const reset=button('secondary','Restore original',async()=>{if(await update(index,'restore'))dismiss()},'undo-2');
    reset.hidden=!item.original;
    footer(reset,el('span','spacer'),button('secondary','Cancel',dismiss),button('primary','Save changes',async()=>{
      if(await update(index,'edit',{title:title.value,detail:detail.value}))dismiss();
    },'check'));
    title.focus();
  }
  function reference(item,back){
    const ref=lookup(item.cite);
    if(!ref)return el('small','danger','Source unavailable');
    const file=files[ref.index];
    const link=button('cite',ref.text,()=>showSource(file,ref.first,turn.partial,back,ref.last,item.quote));
    link.title=file.name+' · '+item.quote;
    link.setAttribute('aria-label','Open '+ref.text+' in '+file.name);
    return link;
  }
  function practice(){
    const queue=turn.items.map((_,i)=>i).filter(i=>!turn.items[i].done);
    const reviewAll=!queue.length;
    if(reviewAll)turn.items.forEach((_,i)=>queue.push(i));
    const total=queue.length;
    let revealed=false;
    function next(){
      show('Study cards','wide practice');
      if(!queue.length){
        const end=el('div','finished');
        end.append(ico('circle-check','badge mint'),el('strong','','Round complete'),el('p','','You reviewed all '+total+(total===1?' card.':' cards.')));
        modal.append(end);footer(button('primary','Done',dismiss));return;
      }
      const index=queue[0],item=turn.items[index];
      const counter=el('div','row');
      counter.append(el('small','',reviewAll?'Review all':'Practice'),el('span','spacer'),el('small','',queue.length+' left'));
      const face=el('div','face');
      face.append(el('div','question',item.title));
      if(revealed){
        face.append(el('div','answer',item.detail),reference(item,next));
      }
      modal.append(counter,face);
      async function grade(done){
        if(!await update(index,'check',{done}))return;
        queue.shift();
        if(!done)queue.push(index);
        revealed=false;
        if(face.isConnected)next();
      }
      if(revealed)footer(button('secondary','Review again',()=>grade(false),'rotate-ccw'),button('primary','Got it',()=>grade(true),'check'));
      else footer(button('primary','Show answer',()=>{revealed=true;next()},'eye'));
      modal.querySelector('.primary')?.focus();
    }
    next();
  }
  function draw(){
    list.replaceChildren();
    const done=turn.items.filter(x=>x.done).length,n=turn.items.length;
    if(!n){
      list.append(el('div','empty',kind==='pairs'?'No cards found. Use one question and answer per line, separated by :: or a tab.':kind==='marked'?'No marked tasks found. Try a line like “TODO: Check the poster”.':'No items with supporting text were found. Try another source or a broader focus.'));
      return;
    }
    const head=el('div','boardHead');
    const summary=el('span','',checklist?done+' of '+n+' done':cards?done+' of '+n+' learned':n+(n===1?' point':' points'));
    head.append(summary);
    if(cards||checklist){
      const meter=el('progress');meter.max=n;meter.value=done;meter.setAttribute('aria-label',summary.textContent);head.append(meter);
    }
    head.append(el('span','spacer'));
    if(cards)head.append(button('chip','Practice',practice,'play'));
    else head.append(el('small','',files.length+(files.length===1?' source':' sources')));
    list.append(head);
    turn.items.forEach((item,index)=>{
      const row=el('div','boardItem'+(item.done?' checked':''));
      if(cards||checklist){
        const box=el('input');box.type='checkbox';box.checked=item.done;
        box.setAttribute('aria-label',(cards?'Learned: ':'Done: ')+item.title);
        box.onchange=async()=>{
          try{if(await update(index,'check',{done:box.checked}))list.querySelectorAll('input')[index]?.focus({preventScroll:true})}
          finally{box.checked=item.done}
        };
        row.append(box);
      }else row.append(el('span','ordinal',String(index+1).padStart(2,'0')));
      const body=el('div','boardCopy'),title=el('strong','',item.title);
      body.append(title);
      if(cards){
        const details=el('details');
        details.append(el('summary','','Show answer'),el('div','',item.detail));body.append(details);
      }else if(item.detail)body.append(el('div','',item.detail));
      if(item.original)body.append(el('small','edited','Edited'));
      const change=button('icon','Edit item '+(index+1),()=>edit(index),'pencil');
      row.append(body,reference(item),change);
      list.append(row);
    });
    if(turn.omitted)list.append(el('div','boardWarning',turn.omitted+' omitted. '+(kind==='pairs'?'Use up to 100 pairs with one question and answer per line.':kind==='marked'?'Use up to 100 tasks with 1,500 characters each.':'Only items with a matching source quote are shown.')));
    if(!turn.local)list.append(el('div','auditLine','Open a line number to check the quote. AI summaries can be wrong.'));
  }
  draw();
  return list;
}

async function quickActions(){
  const [routines,templates]=await Promise.all([api.routines(),api.templates()]);
  show('Quick actions','wide palette');
  const query=textBox('actionSearch','',false,'Search commands, routines and saved prompts…');
  query.setAttribute('aria-label','Search actions');
  const results=el('div','paletteResults scroll');
  const items=[
    ['New chat','plus',()=>newChat(),'Ctrl N'],
    ['Search chats','search',searchChats,'Ctrl K'],
    ['Routines','workflow',openRoutines,'Ctrl J'],
    ...(!state.temporary?[['Lists & cards','list-checks',openBoards]]:[]),
    ...routines.map(r=>[r.name,'bookmark',()=>openRoutine(r),'Saved']),
    ...Object.values(starters).map(r=>[r.name,routineTypes[r.kind].icon,()=>openRoutine(r),'Routine']),
    ['Attach files','paperclip',()=>browse()],
    ...(state.files.length?[['Find in files','search-check',()=>findSource(state.files)]]:[]),
    ...(state.files.length===2?[['Compare files','file-diff',compareFiles]]:[]),
    ['Study a file','book-open',()=>browse(true)],
    ['Review code','code-xml',reviewCode],
    ['Clean a list','list-checks',()=>toolForm('list')],
    ['Calculator','calculator',()=>calculatorDialog(),'='],
    ['Think longer','lightbulb',()=>{if($('reason').hidden)toast('Choose a local model with thinking support.');else $('reason').click()}],
    ['Compare text','columns-2',()=>toolForm('diff')],
    ['Format JSON','braces',()=>toolForm('json')],
    ['Prompt library','book-marked',openPromptLibrary],
    ...templates.map(t=>[t.name,'book-open',()=>insertTemplate(t),'Prompt']),
    ['Memory','layers',()=>memoryList(),'Ctrl M'],
    ['Local chat setup','cpu',chatSetup],
    ['Settings','settings-2',preferences]
  ];
  let selected=0;
  function move(delta){
    const rows=Array.from(results.children);
    if(!rows.length||!rows[0].matches('button'))return;
    selected=(selected+delta+rows.length)%rows.length;
    rows.forEach((r,i)=>r.classList.toggle('active',i===selected));
    rows[selected].scrollIntoView({block:'nearest'});
  }
  function render(){
    selected=0;results.replaceChildren();
    const words=query.value.toLowerCase().trim().split(/\s+/);
    for(const [name,icon,fn,hint] of items.filter(([name])=>words.every(w=>name.toLowerCase().includes(w)))){
      const row=button('option','',()=>{dismiss();fn()},icon);
      row.append(el('span','',name));
      if(hint)row.append(el('kbd','',hint));
      results.append(row);
    }
    if(!results.childElementCount)results.append(el('div','empty','No matching actions.'));
    move(0);
  }
  query.oninput=render;
  query.onkeydown=e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();move(e.key==='ArrowDown'?1:-1)}
    else if(e.key==='Enter'&&!e.isComposing){e.preventDefault();results.querySelector('.active')?.click()}
  };
  modal.append(query,results);render();query.focus();
}
function appendResult(text){
  const next=[input.value,text].filter(Boolean).join('\n\n');
  if(new TextEncoder().encode(next).length>8000)return toast('Copy the result or attach a file for a longer message.');
  input.value=next;resizeInput();input.focus();input.setSelectionRange(next.length,next.length);
}
function calculatorDialog(seed=''){
  if(!free())return;
  show('Calculator','',tools);
  const math=textBox('expression',seed||input.value,false,'(14 + 6) × 3 / 4');
  math.maxLength=600;
  const sample=el('div','calculation');
  modal.append(el('p','','Enter a calculation here or start a chat message with = to calculate locally.'),math,sample,
    el('p','desc','Use + − × ÷, parentheses and whole powers from −30 to 30. Decimal inputs keep their exact value.'));
  const go=button('primary','Keep result',()=>{
    if(!go.disabled){dismiss();run({tool:'calc',prompt:math.value})}
  },'check');
  function update(){
    go.disabled=true;sample.replaceChildren();
    if(!math.value.trim()){sample.append(el('small','','Enter numbers to see the result.'));return}
    try{
      const result=calculate(math.value);
      sample.append(el('small','',result.note),el('strong','',result.answer));
      go.disabled=false;
    }catch(e){sample.append(el('small','danger',e.message))}
  }
  math.oninput=update;math.onkeydown=e=>{if(e.key==='Enter'&&!go.disabled)go.click()};
  footer(button('secondary','Cancel',dismiss),go);
  update();math.select();
}
$('routines').onclick=openRoutines;
$('commands').onclick=quickActions;
