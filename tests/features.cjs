'use strict';
const assert=require('node:assert/strict');
const {Library,build,generate,localModels}=require('../app/core.cjs');
const {calculate}=require('../app/calculator.js');
const {transform}=require('../app/tools.cjs');
const proof=require('../app/evidence.js');
const {material}=require('../app/context.cjs');
const {validateRoutine,markedTasks,routineContext,parseResult,generateRoutine,modify,asText}=require('../app/routines.cjs');

const files=[
  {name:'Club.txt',text:'Thursday\nMira will test the projector.\nBring badges.\nTODO: Print the signs.'},
  {name:'Update.md',text:'Bring badges.\nThe new venue is the library.\n- [x] Charge batteries\n- [ ] Attach labels'}
];
const make=(kind='tasks')=>({name:'After school',kind,focus:'Give the owner if listed.',limit:6});
const reply=(quote,cite='B:L2')=>({title:'Check venue',detail:'Meet in the library.',quote,cite});
const json=(...items)=>JSON.stringify({items});

function sources(){
  const validated=proof.validate(files);
  assert.deepEqual(validated,files);
  assert.throws(()=>proof.validate([...files,...files,...files,...files]),/six/);
  for(const name of ['.env.local','login.key','../Notes.md','notes\\data']){
    assert.throws(()=>proof.validate([{name,text:'some sample text'}]));
  }
  assert.throws(()=>proof.validate([{name:'a.txt',text:'a'.repeat(180001)}]),/180/);
  assert.throws(()=>proof.validate(Array(3).fill({name:'a.txt',text:'a'.repeat(160001)})),/480/);
  const ctx=build({turns:[]},{prompt:'Where do we meet?',files},[],'Balanced');
  assert.ok(ctx.messages.at(-1).content.includes('[B:L2] The new venue is the library.'));
  assert.ok(ctx.messages.at(-1).content.includes('[A:L2] Mira will test the projector.'));
  const lookup=proof.references({files,sourceLines:[[1,2,4],[1,2,3]]});
  assert.equal(lookup('[B:L2–L3]').last,3);
  for(const ref of ['L2','A:L1-L4','B:L2-A:L3','B:L2-1','C:L1','B:L0','[B:L2','A:L123456789'])
    assert.equal(lookup(ref),null,ref);
  const groups=Array.from({length:6},(_,i)=>({name:'Notes '+i,text:'background '.repeat(2400)+' maple tree '+i}));
  const long=material(groups,'maple tree');
  assert.equal(long.partial,true);
  for(let i=0;i<6;i++)assert.match(long.sent[i].get(1),/maple tree/);
  assert.ok(Buffer.byteLength(long.text)<15000);
  const legacy=proof.references({file:files[0],lines:[1,2]});
  assert.equal(legacy('L2').first,2);
  console.log('PASS  Six-source retrieval, file limits, line ranges and legacy citations');
}

function checks(){
  const turn={files,routine:make()};
  const ctx=routineContext(turn,[]);
  const valid=parseResult(json(reply('new venue is the library')),turn,ctx);
  assert.equal(valid.items[0].cite,'B:L2');
  const mismatch=parseResult(json(reply('test the projector','B:L2')),turn,ctx);
  assert.equal(mismatch.items[0].cite,'A:L2');
  const bad=parseResult(json(reply('Bring badges.','F:L1'),reply('made-up claim'),reply(''),reply('a')),turn,ctx);
  assert.deepEqual([bad.items.length,bad.omitted],[0,4]);
  assert.equal(parseResult('bad JSON',turn,ctx).invalid,true);
  const longer={files:[{name:'Large.txt',text:'unseen prefix '+'x'.repeat(21000)+' lighthouse'}],routine:{...make(),focus:'lighthouse'}};
  const excerpt=routineContext(longer,[]);
  assert.equal(parseResult(json(reply('unseen prefix','L1')),longer,excerpt).items.length,0);
  assert.equal(parseResult(json(reply('lighthouse','L1')),longer,excerpt).items.length,1);
  assert.throws(()=>validateRoutine({kind:'run',name:'example'}));
  assert.throws(()=>validateRoutine({...make(),limit:13}));
  const marked={files,routine:make('marked'),...markedTasks(files)};
  assert.equal(marked.items.length,3);
  assert.deepEqual(marked.items.map(i=>i.done),[false,true,false]);
  modify(marked,{action:'check',index:0,done:true});
  modify(marked,{action:'edit',index:0,title:'Print two signs',detail:'Before lunch'});
  assert.match(marked.answer,/\[x\] Print two signs/);
  assert.equal(marked.items[0].quote,'Print the signs.');
  modify(marked,{action:'restore',index:0});
  assert.match(asText(marked),/\[x\] Print the signs./);
  assert.throws(()=>modify(marked,{action:'edit',index:3,title:'Missing'}));
  assert.equal(markedTasks([{name:'large',text:'TODO: read\n'.repeat(103)}]).omitted,3);
  const pairs=markedTasks([{name:'Deck.tsv',text:'Ocean :: Pacific\nPlanet\tEarth\nunfinished\nno answer :: '}],'pairs');
  assert.equal(pairs.items.length,2);
  assert.equal(pairs.items[1].detail,'Earth');
  assert.equal(pairs.omitted,2);
  console.log('PASS  Exact quote checks, ambiguity, excerpt boundaries, task progress and undo');
}

function storage(){
  const lib=new Library(':memory:');
  try{
    const scope=lib.saveRoutine(make())[0];
    lib.saveRoutine({...scope,focus:'Use a short title.'});
    assert.equal(lib.routines()[0].focus,'Use a short title.');
    assert.deepEqual(lib.deleteRoutine(scope.id),[]);
    assert.throws(()=>lib.saveRoutine(scope));
    const old={turns:[{file:files[0],prompt:'sample',answer:'[L2]',lines:[2]}]};
    lib.db.prepare('INSERT INTO chats VALUES (?,?,?,?)').run('old','Earlier',100,JSON.stringify(old));
    const chat=lib.get('old');
    assert.equal(chat.turns[0].files[0].text,files[0].text);
    const task={id:'m1',files,routine:make('marked'),...markedTasks(files)};
    chat.turns.push(task,{id:'m2',files});
    lib.save({...chat,temporary:true,id:'private'});
    assert.equal(lib.get('private'),undefined);
    assert.equal(lib.boards().length,0);
    lib.save(chat);
    assert.equal(lib.boards()[0].done,1);
    assert.equal(lib.get('old').turns[2].files[1].text,files[1].text);
    const snapshot=JSON.parse(lib.db.prepare('SELECT body FROM chats WHERE id=?').get('old').body);
    assert.equal(snapshot.snapshots.length,2);
    modify(task,{index:0,action:'check',done:true});
    lib.save(chat);
    assert.equal(lib.boards()[0].done,2);
    lib.rename(chat.id,'Renamed');
    assert.equal(lib.boards()[0].title,'Renamed');
    lib.remove(chat.id);
    assert.equal(lib.boards().length,0);
    assert.equal(lib.db.prepare('SELECT count(*) AS n FROM boards').get().n,0);
    console.log('PASS  Existing conversations, snapshot reuse, routine editing, temporary mode and board cleanup');
  }finally{lib.close()}
}

function maths(){
  for(const [input,expected] of [
    ['= 2*4 + 3','11'],['0.1 + 0.2','0.3'],['(14 + 6) × 3 ÷ 4','15'],
    ['2^3^2','512'],['-2^2','-4'],['(-2)^2','4'],['2^-2','0.25'],
    ['8 / 24','1 / 3'],['999999999999999999 + 1','1000000000000000000']
  ])assert.equal(calculate(input).answer,expected,input);
  for(const input of ['','0/0','1/0','(2','2(3)','2**3','1e2','2^31','0^-2','1 2','abc()', '1+'.repeat(110)+'1'])
    assert.throws(()=>calculate(input));
  assert.equal(transform('list','note20.md\nnote3.md\nnote1.md\nnote9.md','',{order:'az',format:'plain',dedupe:true}).answer,'note1.md\nnote3.md\nnote9.md\nnote20.md');
  console.log('PASS  Decimal arithmetic, operator precedence, fractions, bounds and natural file sorting');
}

async function safety(){
  const control=new AbortController();
  const turn={files,routine:make(),model:'sample'};
  let attempts=0;
  const response=await generateRoutine(turn,[],control.signal,()=>{},async(model,messages,signal,emit,opts)=>{
    assert.equal(opts.format.type,'object');attempts++;
    emit(attempts===1?json(reply('not in the data')):json(reply('new venue is the library')));
    return {tokens:2};
  });
  assert.equal(response.attempts,2);
  assert.equal(response.items.length,1);
  await assert.rejects(()=>generateRoutine(turn,[],control.signal,()=>{},async(_m,_q,_s,emit)=>{
    emit('not JSON');return {};
  }),/No generated items/);
  control.abort();
  await assert.rejects(()=>generateRoutine(turn,[],control.signal,()=>{},()=>assert.fail('Cancelled work ran.')),e=>e.name==='AbortError');
  const fetchOriginal=globalThis.fetch;
  let calls=0,answer='';
  try{
    globalThis.fetch=async(url,options)=>{
      assert.ok(url.startsWith('http://127.0.0.1:11434/'));assert.equal(options.redirect,'error');
      if(url.endsWith('/api/tags'))return Response.json({models:[{name:'local',capabilities:['completion','thinking']},{name:'remote',remote_host:'example.invalid'}]});
      calls++;
      assert.equal(JSON.parse(options.body).think,true);
      return new Response([JSON.stringify({message:{thinking:'hidden'}}),JSON.stringify({message:{content:'OK'},done:true})].join('\n'));
    };
    await assert.rejects(()=>generate('remote',[],new AbortController().signal,()=>{}),/local chat model/);
    assert.equal(calls,0);
    await generate('local',[],new AbortController().signal,s=>answer+=s,{reasoning:true});
    assert.equal(answer,'OK');
    assert.equal(calls,1);
    assert.deepEqual(localModels([{name:'x-cloud'},{name:'x',remote_model:'x'}]),[]);
  }finally{globalThis.fetch=fetchOriginal}
  console.log('PASS  Bounded retries, stop, local-only provider, response filtering and final stream packet');
}
module.exports=async()=>{sources();checks();storage();maths();await safety()};
