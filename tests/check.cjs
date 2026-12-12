'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {Library, applicable, instruction, localModels, build, generate, provider} = require('../app/core.cjs');
const {transform} = require('../app/tools.cjs');
async function check() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'Quillnory-test-'));
  const file = path.join(folder, 'test.sqlite');
  let library = new Library(file);
  try {
    const correction = instruction('Correction for study plan: Give me three steps.');
    assert.throws(() => library.rule('save', {text:'a'.repeat(351)}), /350/);
    const rules = library.rule('save', correction);
    assert.equal(applicable(rules, 'Write a study plan.').length, 1);
    assert.equal(applicable(rules, 'Write a study planner.').length, 0);
    assert.equal(build({temporary:true,turns:[]}, {prompt:'study plan'}, rules, 'Brief').used.length, 0);
    library.rule('save', {...rules[0], text:'Use numbered steps.'});
    assert.equal(library.rule('undo', rules[0])[0].text, correction.text);
    library.close();
    library = new Library(file);
    assert.equal(library.rules()[0].text, correction.text);
    assert.equal(applicable(library.rule('toggle',rules[0]),'study plan').length,0);
    console.log('PASS  Saved corrections, topic scope, restart, undo and disable');
    library.saveTemplate({name:'Weekly report',body:'Summarize {{input}}.'});
    const templateId = library.templates()[0].id;
    library.close();
    library = new Library(file);
    assert.equal(library.templates()[0].body,'Summarize {{input}}.');
    library.saveTemplate({id:templateId,name:'Summary',body:'Rewrite {{input}}.'});
    assert.equal(library.templates()[0].name,'Summary');
    library.deleteTemplate(templateId);
    assert.equal(library.templates().length,0);
    console.log('PASS  Prompt template creation, restart, update and removal');
    const prefs = {format:'numbered',order:'az',dedupe:true};
    assert.equal(transform('list','pear\nApple\nPEAR','',prefs).answer,'1. Apple\n2. pear');
    assert.equal(transform('diff','  red\nblue','  red\ngreen',prefs).answer,'    red\n− blue\n+ green');
    const formatted = transform('json','{"id":123456789123456789,"id":2}','',prefs);
    assert.match(formatted.answer,/123456789123456789/);
    assert.equal((formatted.answer.match(/"id"/g)||[]).length,2);
    assert.equal(transform('json','[no]','',prefs).invalid,true);
    console.log('PASS  List cleanup, line comparison, JSON precision and invalid input');
    const filtered = localModels([{name:'local'},{name:'cloud-chat'},{name:'remote',remote_host:'example.invalid'},{name:'remote2',remote_model:'remote'}]);
    assert.deepEqual(filtered.map(m=>m.name),['local']);
    console.log('PASS  Local model filtering');
    const {findDocumentLines} = require('../app/document-search.js');
    const rows = ['x.y + [ok] [ok]', 'CAFE CAFÉ', 'écaféine café café_1', 'x'.repeat(17000)+'café'];
    assert.deepEqual(findDocumentLines(rows,'[ok]'), [{line:1,first:6,width:4,count:2}]);
    assert.deepEqual(findDocumentLines(rows,'café',{wholeWord:true}).map(r=>[r.line,r.count]), [[2,1],[3,1]]);
    assert.equal(findDocumentLines(rows,'café',{matchCase:true}).length,2);
    assert.equal(findDocumentLines(rows,'x.*y').length,0);
    assert.equal(findDocumentLines(rows,'café').at(-1).first,17000);
    assert.deepEqual(findDocumentLines(rows,''),[]);
    const reference = build({turns:[]},{prompt:'budget',file:{name:'Sample', text:'Intro\n'+'x'.repeat(17000)+'budget is 84'}},[],'Brief');
    assert.match(reference.messages.at(-1).content,/\[L2\][^\n]*budget is 84/);
    assert.equal(reference.partial,true);
    console.log('PASS  Literal document search, Unicode words, case, repeats and long lines');
    await require('./features.cjs')();
    if (process.argv.includes('--model')) {
      const engine = await provider(false);
      assert.ok(engine.models.length,'Open Quillnory and select an installed model before the live test.');
      const model = engine.models[0].name;
      const {messages} = build({turns:[]},{prompt:'Return only the sum of 138 and 47.'},[],'Balanced');
      let output = '';
      const stats = await generate(model,messages,new AbortController().signal,chunk=>output+=chunk);
      assert.equal(output.trim(),'185');
      console.log('PASS  '+model+' returned 185 in '+(stats.ms/1000).toFixed(2)+' seconds');
    }
  } finally {
    library.close();
    fs.unlinkSync(file);
    fs.rmdirSync(folder);
  }
}
check().catch(error=>{console.error(error);process.exitCode=1});
