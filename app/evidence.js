'use strict';

// Shared by the isolated desktop renderer and the local inference process.
const Evidence = (() => {
  const limits = {count:6, perFile:180000, total:480000};
  const label = index => String.fromCharCode(65 + index);
  const filesOf = turn => turn?.files ?? (turn?.file ? [turn.file] : []);
  const key = (index, line, count) => (count > 1 ? label(index) + ':' : '') + 'L' + line;

  function validate(files) {
    if (!Array.isArray(files) || files.length > limits.count) throw Error('Use up to six files or notes at a time.');
    let total = 0;
    return files.map(file => {
      if (typeof file?.text !== 'string' || file.text.length > limits.perFile || !file.text.trim() || file.text.includes('\0'))
        throw Error('Use a readable document with 1–180,000 characters.');
      if ((total += file.text.length) > limits.total)
        throw Error('Use up to 480,000 characters across these files. Remove one or choose a shorter version.');
      const name = typeof file.name === 'string' ? file.name.trim().replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,' ') : '';
      if (!name || name.length > 200 || /[\\/]/.test(name)) throw Error('Choose a file with a shorter, plain file name.');
      if (/(^|\.)(?:pem|key|env(?:\..*)?|pfx|p12|kdbx)$/i.test(name) || /-----BEGIN [\w ]*PRIVATE KEY-----/.test(file.text))
        throw Error('Choose a document without private keys or credentials.');
      return {name, text:file.text.replace(/\r\n?/g,'\n')};
    });
  }

  // Only make a link when every cited line was available to the model.
  function parse(value, count, allowed) {
    if (typeof value !== 'string' || value.length > 42 || !count) return null;
    const m = value.trim().match(/^\[?(?:([A-F])\s*[:.]\s*)?L([1-9]\d{0,5})(?:\s*[-–]\s*(?:([A-F])\s*:\s*)?L?([1-9]\d{0,5}))?\]?$/i);
    if (!m || (count > 1 && !m[1]) || value.trim().startsWith('[') !== value.trim().endsWith(']')) return null;
    const index = (m[1] || 'A').toUpperCase().charCodeAt(0)-65;
    const first = Number(m[2]), last = Number(m[4] || m[2]);
    const lines = allowed[index];
    if (index >= count || !lines || (m[3] && m[3].toUpperCase() !== label(index)) ||
        last < first || last - first >= lines.size) return null;
    for (let n = first; n <= last; n++) if (!lines.has(n)) return null;
    return {index, first, last, text:key(index,first,count)+(last === first ? '' : '–L'+last)};
  }

  function references(turn) {
    const count = filesOf(turn).length;
    const lines = turn.sourceLines || (turn.lines ? [turn.lines] : []);
    const sets = lines.map(group=>new Set(group));
    return value => parse(value, count, sets);
  }
  const pattern = () => /\[(?:[A-F]\s*[:.]\s*)?L\d+(?:\s*[-–]\s*(?:[A-F]\s*:\s*)?L?\d+)?\]/gi;
  return {limits, filesOf, label, key, validate, parse, references, pattern};
})();
if (typeof module !== 'undefined') module.exports = Evidence;
