'use strict';
const {contextBridge, ipcRenderer}=require('electron');
const api={};
for(const name of ['initial','routines','saveRoutine','deleteRoutine','updateItem','provider','settings','recent','load','forgetTemporary','rename','remove','rule','match','instruction','templates','saveTemplate','deleteTemplate','send','stop','export','window','copy','shortcut']){
  api[name]=(...args)=>ipcRenderer.invoke(name,...args);
}
api.listen=handler=>{ipcRenderer.on('progress',(_,event)=>handler(event))};
contextBridge.exposeInMainWorld('quillnory',api);
