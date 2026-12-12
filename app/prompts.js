'use strict';

const starterPrompts = [
  {name:'Review code',body:'Review the following code for bugs. Explain the most important fix and show a corrected snippet.\n\n{{input}}'},
  {name:'Shorten a draft', body:'Make this shorter while keeping the meaning and the writer’s voice. Return only the revised text.\n\n{{input}}'},
  {name:'Quiz me on a topic', body:'Ask me one practice question about {{input}}. Wait for my response before explaining the answer.'},
  {name:'Draft GitHub release notes', body:'Use only the changes and test results below. Write concise Markdown release notes with headings for Changes, Tests, and Known limits. Mark missing information as unspecified. Leave out private details.\n\n{{input}}'}
];

function insertTemplate(template) {
  const hasSlot = template.body.includes('{{input}}');
  show(template.name, 'wide', openPromptLibrary);
  const fieldBox = textBox('templateInput', input.value, true, 'Paste your notes here…');
  fieldBox.rows = 4;
  if (hasSlot) field(modal, 'Text to use', fieldBox);
  const preview = el('pre', 'output');
  preview.setAttribute('aria-label', 'Draft preview');
  modal.append(el('p', 'desc', 'Review your draft before inserting it into the chat.'), preview);
  function update() {
    if (hasSlot) preview.textContent = template.body.replaceAll('{{input}}', () => fieldBox.value);
    else preview.textContent = [input.value, template.body].filter(Boolean).join('\n\n');
  }
  fieldBox.oninput = update;
  update();
  footer(button('secondary','Cancel',dismiss),button('primary','Insert draft',()=>{
    if (hasSlot && !fieldBox.value.trim()) return report('Add some text first.');
    if (new TextEncoder().encode(preview.textContent).length > 8000) return report('Shorten the draft to fit the 8 KB message limit.');
    input.value = preview.textContent;
    dismiss();
    resizeInput();
    input.focus();
  },'arrow-right'));
  if(hasSlot) fieldBox.focus();
}

function editTemplate(item={}) {
  show(item.id?'Edit prompt':'New prompt','wide',openPromptLibrary);
  const name = textBox('templateName',item.name||'',false,'e.g. Weekly update');
  const body = textBox('templateBody',item.body||'',true,'Summarize these notes in three bullets.\n\n{{input}}');
  name.maxLength=70;
  body.rows=5;
  field(modal,'Title',name);
  field(modal,'Prompt text',body);
  modal.append(el('p','desc','Use {{input}} where you want to insert new text each time. Templates are saved on this PC.'));
  footer(button('secondary','Cancel',openPromptLibrary),button('primary','Save prompt',async()=>{
    await api.saveTemplate({id:item.id,name:name.value,body:body.value});
    await openPromptLibrary();
  },'check'));
  name.focus();
}

async function openPromptLibrary() {
  const saved = await api.templates();
  show('Prompt library','wide');
  modal.append(el('p','','Choose a reusable prompt and fill in the details. You can edit the draft before sending.'));
  const list = el('div','toolsgrid');
  for (const item of [...saved,...starterPrompts]) {
    const row = el('div','row');
    const choice = option(item.name,item.id?'Saved on this PC':'Starter prompt','book-open',()=>insertTemplate(item));
    row.append(choice);
    if (item.id) {
      row.append(button('icon','Edit '+item.name,()=>editTemplate(item),'pencil'));
      row.append(button('icon','Remove '+item.name,()=>{
        show('Remove prompt?');
        modal.append(el('p','','Remove “'+item.name+'” from your local library?'));
        footer(button('secondary','Cancel',openPromptLibrary),button('destroy','Remove prompt',async()=>{
          await api.deleteTemplate(item.id);
          await openPromptLibrary();
        }));
      },'trash-2'));
    }
    list.append(row);
  }
  modal.append(list);
  footer(button('secondary','Done',dismiss),button('primary','New prompt',()=>editTemplate(),'plus'));
}
$('promptLibrary').onclick = openPromptLibrary;
