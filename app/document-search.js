'use strict';

// The renderer and the release checks use the same literal, single-line search.
function findDocumentLines(rows, query, { matchCase = false, wholeWord = false } = {}) {
  if (!query || /[\r\n]/.test(query)) return [];
  const literal = query.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&');
  const word = '[\\p{L}\\p{N}\\p{M}_]';
  const pattern = wholeWord ? '(?<!' + word + ')' + literal + '(?!' + word + ')' : literal;
  const regex = new RegExp(pattern, matchCase ? 'gu' : 'giu');
  const hits = [];
  for (let index = 0; index < rows.length; index++) {
    const match = regex.exec(rows[index]);
    if (!match) continue;
    let count = 1;
    while (regex.exec(rows[index])) count++;
    hits.push({ line: index + 1, first: match.index, width: match[0].length, count });
  }
  return hits;
}

if (typeof module !== 'undefined') module.exports = { findDocumentLines };
