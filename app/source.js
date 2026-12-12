'use strict';

function quotePreview(turn,reply){
  const files=Evidence.filesOf(turn),lookup=Evidence.references(turn);
  const rows=files.map(file=>file.text.split('\n'));
  const sources=new Set();
  const cites=turn.items||Array.from(reply.querySelectorAll('.prose .cite'),node=>({cite:node.textContent}));
  for(const item of cites){
    const ref=lookup(item.cite);
    if(!ref)continue;
    const quote=item.quote||rows[ref.index].slice(ref.first-1,ref.last).join('\n');
    sources.add('['+ref.text+'] '+files[ref.index].name+'\n> '+quote.replaceAll('\n','\n> '));
  }
  show('Copy with quotes','wide');
  modal.append(el('p','','Review the answer, file names and exact passages before copying. You can edit this copy without changing your chat.'));
  const draft=textBox('quoteDraft',turn.answer+'\n\n## Source quotes\n\n'+[...sources].join('\n\n'),true);
  draft.rows=14;draft.setAttribute('aria-label','Answer with source quotes');
  modal.append(draft);
  footer(button('secondary','Cancel',dismiss),button('primary','Copy to clipboard',async()=>{
    if(!draft.value.trim())return report('Add something to copy.');
    if(draft.value.length>6000000)return report('Select a shorter set of passages.');
    await api.copy(draft.value);dismiss();toast('Answer and quotes copied.');
  },'copy'));
}

function showSource(file, line, partial = false, back, last=line, quote='') {
  show(file.name, 'source', back);
  modal.append(el('p', '', partial
    ? 'Quillnory received selected excerpts. Check the citation against this full local copy.'
    : 'Line numbers refer to this local text copy. PDF page labels appear in the text.'));
  const rows = file.text.split('\n');
  const pane = el('div', 'sourcePane scroll');
  const start = Math.floor(((line || 1) - 1) / 300) * 300;
  const end = Math.min(Math.max(start + 300, last||0), rows.length);
  let target;
  if (start) pane.append(button('option', 'Show earlier lines', () => showSource(file, start, partial, back), 'arrow-up'));
  for (let i = start; i < end; i++) {
    const selected = line && i+1>=line && i+1<=last;
    const row = el('div', 'srcLine' + (selected ? ' highlight' : ''));
    const text=el('span','',rows[i]||' ');
    const offset=quote&&selected?rows[i].indexOf(quote):-1;
    if(offset>=0)text.replaceChildren(rows[i].slice(0,offset),el('mark','',quote),rows[i].slice(offset+quote.length));
    row.append(el('b', '', 'L' + (i + 1)), text);
    pane.append(row);
    if (line === i + 1) target = row;
  }
  if (end < rows.length) pane.append(button('option', 'Show later lines', () => showSource(file, end + 1, partial, back), 'arrow-down'));
  modal.append(pane);
  footer(button('secondary', 'Find in file', () => findSource(file, partial), 'search'),
    button('secondary', line?'Copy quote':'Copy text', async e=>{
      const control=e.currentTarget;
      await api.copy(line?file.name+' [L'+line+(last>line?'–L'+last:'')+']\n'+rows.slice(line-1,last).join('\n'):file.text);
      control.textContent='Copied';
    }, 'copy'), button('primary', 'Done', dismiss));
  (target?.querySelector('mark')||target)?.scrollIntoView({ block: 'center' });
}

function findSource(selection, partial = false) {
  const files=Array.isArray(selection)?selection:[selection];
  const multi=files.length>1;
  const documents=files.map(file=>file.text.split('\n'));
  const file=files[0];
  const query = textBox('fileQuery', '', false, 'Find a word or phrase…');
  query.setAttribute('aria-label', 'Find in file');
  query.maxLength = 350;
  const options = el('div', 'findOptions');
  function toggle(label) {
    const wrap = el('label', 'checkrow'), checkbox = el('input');
    checkbox.type = 'checkbox';
    wrap.append(checkbox, label);
    options.append(wrap);
    return checkbox;
  }
  const matchCase = toggle('Match case'), wholeWord = toggle('Whole word');
  const status = el('div', 'findStatus');
  status.setAttribute('role', 'status');
  const results = el('div', 'findResults scroll');
  let hits = [], page = 0;
  const pageSize = 25;

  function open() {
    show(multi?'Find in files':'Find in file', 'source', multi?undefined:() => showSource(file, null, partial));
    modal.append(el('p', 'sourceMeta', (multi?files.length+' files':file.name) + ' · ' + documents.reduce((s,rows)=>s+rows.length,0).toLocaleString() + ' lines'), query, options, status, results);
    query.focus();
  }
  function insert(quote) {
    const combined = input.value + (input.value ? '\n\n' : '') + quote;
    if (new TextEncoder().encode(combined).length > 8000) return report(new Error('This line would exceed the 8 KB message limit. Open the line and select a shorter passage.'));
    input.value = combined;
    dismiss();
    resizeInput();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
  function draw() {
    const count = hits.reduce((sum, hit) => sum + hit.count, 0);
    status.textContent = !query.value ? (multi?'Search all attached files on this PC.':'Search the entire document on this PC.') :
      !count ? (multi?'No matches across these files.':'No matches in this file.') : count.toLocaleString() + (count === 1 ? ' match on ' : ' matches on ') +
      hits.length.toLocaleString() + (hits.length === 1 ? ' line' : ' lines');
    results.replaceChildren();
    results.scrollTop = 0;
    for (const hit of hits.slice(page * pageSize, (page + 1) * pageSize)) {
      const file=files[hit.index];
      const text = documents[hit.index][hit.line - 1];
      const left = Math.max(0, hit.first - 80), right = Math.min(text.length, hit.first + hit.width + 150);
      const item = el('div', 'findHit'), jump = button('hitLink', Evidence.key(hit.index, hit.line, files.length), () => showSource(file, hit.line, partial, open));
      jump.title = 'Read the surrounding lines';
      const snippet = el('div', 'findSnippet');
      snippet.append((left ? '…' : '') + text.slice(left, hit.first),
        el('mark', '', text.slice(hit.first, hit.first + hit.width)), text.slice(hit.first + hit.width, right) + (right < text.length ? '…' : ''));
      const quote = file.name + ' [L' + hit.line + ']\n' + text;
      const actions = el('div', 'hitActions');
      const copyButton = button('chip', 'Copy quote', async () => {
        await api.copy(quote);
        copyButton.textContent = 'Copied';
        setTimeout(() => { copyButton.textContent = 'Copy quote'; }, 1400);
      });
      if(multi)actions.append(el('small','resultFile',file.name));
      actions.append(copyButton, button('chip', 'Add to draft', () => insert(quote), 'quote'));
      item.append(jump, snippet, actions);
      results.append(item);
    }
    if (hits.length > pageSize) {
      const nav = el('div', 'findPages');
      const prev = button('secondary', 'Previous', () => { page--; draw(); });
      const next = button('secondary', 'Next', () => { page++; draw(); });
      prev.disabled = page === 0;
      next.disabled = (page + 1) * pageSize >= hits.length;
      nav.append(prev, el('span', '', (page + 1) + ' / ' + Math.ceil(hits.length / pageSize)), next);
      results.append(nav);
    }
  }
  function search() {
    page = 0;
    hits = documents.flatMap((rows,index)=>findDocumentLines(rows, query.value, { matchCase: matchCase.checked, wholeWord: wholeWord.checked }).map(hit=>({...hit,index})));
    draw();
  }
  query.oninput = matchCase.onchange = wholeWord.onchange = search;
  open();
  draw();
}
