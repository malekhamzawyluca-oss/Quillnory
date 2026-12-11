'use strict';

function showSource(file, line, partial = false, back) {
  show(file.name, 'source', back);
  modal.append(el('p', '', partial
    ? 'Quillnory received selected excerpts. Check the citation against this full local copy.'
    : 'Line numbers refer to this local text copy. PDF page labels appear in the text.'));
  const rows = file.text.split('\n');
  const pane = el('div', 'sourcePane scroll');
  const start = Math.floor(((line || 1) - 1) / 300) * 300;
  const end = Math.min(start + 300, rows.length);
  let target;
  if (start) pane.append(button('option', 'Show earlier lines', () => showSource(file, start, partial, back), 'arrow-up'));
  for (let i = start; i < end; i++) {
    const row = el('div', 'srcLine' + (line === i + 1 ? ' highlight' : ''));
    row.append(el('b', '', 'L' + (i + 1)), el('span', '', rows[i] || ' '));
    pane.append(row);
    if (line === i + 1) target = row;
  }
  if (end < rows.length) pane.append(button('option', 'Show later lines', () => showSource(file, end + 1, partial, back), 'arrow-down'));
  modal.append(pane);
  footer(button('secondary', 'Find in file', () => findSource(file, partial), 'search'),
    button('secondary', 'Copy text', () => copy(file.text), 'copy'), button('primary', 'Done', dismiss));
  target?.scrollIntoView({ block: 'center' });
}

function findSource(file, partial = false) {
  const rows = file.text.split('\n');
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
    show('Find in file', 'source', () => showSource(file, null, partial));
    modal.append(el('p', 'sourceMeta', file.name + ' · ' + rows.length.toLocaleString() + ' lines'), query, options, status, results);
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
    status.textContent = !query.value ? 'Search the entire document on this PC.' :
      !count ? 'No matches in this file.' : count.toLocaleString() + (count === 1 ? ' match on ' : ' matches on ') +
      hits.length.toLocaleString() + (hits.length === 1 ? ' line' : ' lines');
    results.replaceChildren();
    results.scrollTop = 0;
    for (const hit of hits.slice(page * pageSize, (page + 1) * pageSize)) {
      const text = rows[hit.line - 1];
      const left = Math.max(0, hit.first - 80), right = Math.min(text.length, hit.first + hit.width + 150);
      const item = el('div', 'findHit'), jump = button('hitLink', 'L' + hit.line, () => showSource(file, hit.line, partial, open));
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
    hits = findDocumentLines(rows, query.value, { matchCase: matchCase.checked, wholeWord: wholeWord.checked });
    draw();
  }
  query.oninput = matchCase.onchange = wholeWord.onchange = search;
  open();
  draw();
}
