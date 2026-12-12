'use strict';

// Only copied into the throwaway, extracted verification folder by npm run verify.
// Boot the shipped main process and renderer with an isolated profile, offline.
const fs=require('node:fs');
const path=require('node:path');
const {app}=require('electron');
const profile=process.env.QUILLNORY_DATA_DIR;
if(!profile || !path.isAbsolute(profile) || !process.env.QUILLNORY_TEST_REPORT){
  throw Error('Use npm run verify to run the desktop checks.');
}
const core=require('./core.cjs');
core.provider=async()=>({online:false,installed:false,models:[]});
app.disableHardwareAcceleration();
let finished=false;
function finish(error){
  if(finished)return;
  finished=true;
  fs.writeFileSync(process.env.QUILLNORY_TEST_REPORT,error?String(error.stack||error):'PASS');
  app.exit(error?1:0);
}
setTimeout(()=>finish(Error('Desktop timed out')),40000);
process.on('uncaughtException',finish);
process.on('unhandledRejection',finish);
app.on('browser-window-created',(_event,win)=>{
  win.show=()=>{};
  win.webContents.on('did-fail-load',(_event,_code,description)=>finish(Error(description)));
  win.webContents.on('render-process-gone',(_event,details)=>finish(Error(details.reason)));
  win.webContents.once('did-finish-load',async()=>{
    try{
      const result=await win.webContents.executeJavaScript('('+smoke.toString()+')()');
      if(result!=='ready')throw Error('Missing renderer result.');
      finish();
    }catch(error){finish(error)}
  });
});
require('./main.cjs');

async function smoke(){
  const byId=id=>document.getElementById(id);
  const find=selector=>document.querySelector(selector);
  const press=selector=>{
    const b=find(selector);
    if(!b||b.disabled)throw Error('Missing or disabled: '+selector);
    b.click();
  };
  const until=async(predicate,label)=>{
    for(let i=0;i<200;i++){
      if(predicate())return;
      await new Promise(r=>setTimeout(r,25));
    }
    throw Error(label+' timed out. '+(find('.inlineError')?.textContent||''));
  };
  function type(id,text){
    byId(id).value=text;
    byId(id).dispatchEvent(new Event('input',{bubbles:true}));
  }
  await until(()=>byId('modelName').textContent==='Ollama offline','Local-only boot');
  press('#routines');
  await until(()=>find('.routineGrid'),'Open routines');
  press('.routineGrid .startRoutine:last-child');
  type('routineNotes','TODO: Print the signs\n- [x] Reserve the room');
  press('#modal .primary');
  await until(()=>document.querySelectorAll('.boardItem').length===2,'Local task extraction');
  press('.boardItem input');
  await until(()=>document.querySelectorAll('.boardItem.checked').length===2,'Save progress');
  press('.boardItem .cite');
  await until(()=>find('.srcLine mark')?.textContent==='Print the signs','Source quote');
  press('#modal .heading .icon:last-child');
  press('#new');
  press('.histrow .open');
  await until(()=>document.querySelectorAll('.boardItem.checked').length===2,'Reopen checklist');
  press('#new');
  type('prompt','=0.1+0.2');
  press('#send');
  await until(()=>find('.output')?.textContent==='0.3','Local calculator');
  press('#new');
  press('#commands');
  await until(()=>byId('actionSearch'),'Action menu');
  type('actionSearch','clean a list');
  press('.paletteResults .active');
  type('toolInput','Pear\napple\nPEAR');
  press('#modal .primary');
  await until(()=>find('.output')?.textContent==='apple\nPear','List cleanup');
  press('#new');
  press('#study');
  type('routineNotes','Card one :: First answer\nCard two :: Second answer');
  press('#modal .primary');
  await until(()=>document.querySelectorAll('.boardItem').length===2,'Offline card import');
  press('.boardHead button');
  press('#modal .primary');
  await until(()=>find('.face .answer')?.textContent==='First answer','Study answer');
  press('#modal .primary');
  await until(()=>find('.boardItem.checked'),'Learned card');
  press('#modal .heading .icon:last-child');
  press('#new');
  await until(()=>!byId('resume').hidden,'Resume unfinished work');
  press('#temporary');
  type('prompt','=2*(7+1)');
  press('#send');
  await until(()=>find('.output')?.textContent==='16','Temporary result');
  if(document.querySelectorAll('.histrow').length!==4)throw Error('Temporary result appeared in history');
  return 'ready';
}
