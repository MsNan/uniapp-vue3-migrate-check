'use strict';

/** 把 // 和块注释换成空格，保留换行，这样行号不变。字符串和模板字符串里的内容不动。 */
function stripJsComments(text) {
  let out = '';
  const n = text.length;
  let i = 0;
  const push = (ch) => { out += ch; };

  function readLineComment() {
    i += 2;
    out += '  ';
    while (i < n && text[i] !== '\n') {
      push(' ');
      i++;
    }
  }
  function readBlockComment() {
    i += 2;
    out += '  ';
    while (i < n) {
      if (text[i] === '*' && text[i + 1] === '/') {
        out += '  ';
        i += 2;
        return;
      }
      push(text[i] === '\n' ? '\n' : ' ');
      i++;
    }
  }
  function readString(quote) {
    push(text[i++]);
    while (i < n) {
      const c = text[i];
      push(c);
      i++;
      if (c === '\\') {
        if (i < n) { push(text[i]); i++; }
        continue;
      }
      if (c === quote) return;
    }
  }
  function readTemplate() {
    push(text[i++]); // opening backtick
    while (i < n) {
      const c = text[i];
      if (c === '\\') {
        push(c);
        i++;
        if (i < n) { push(text[i]); i++; }
        continue;
      }
      if (c === '`') { push(c); i++; return; }
      if (c === '$' && text[i + 1] === '{') {
        push(c); push(text[i + 1]); i += 2;
        readTemplateExpr();
        continue;
      }
      push(c);
      i++;
    }
  }
  function readTemplateExpr() {
    let depth = 1;
    while (i < n && depth > 0) {
      const c = text[i];
      if (c === "'" || c === '"') { readString(c); continue; }
      if (c === '`') { readTemplate(); continue; }
      if (c === '/' && text[i + 1] === '/') { readLineComment(); continue; }
      if (c === '/' && text[i + 1] === '*') { readBlockComment(); continue; }
      if (c === '{') depth++;
      else if (c === '}') {
        depth--;
        if (depth === 0) { push(c); i++; return; }
      }
      push(c);
      i++;
    }
  }

  while (i < n) {
    const c = text[i];
    if (c === "'" || c === '"') { readString(c); continue; }
    if (c === '`') { readTemplate(); continue; }
    if (c === '/' && text[i + 1] === '/') { readLineComment(); continue; }
    if (c === '/' && text[i + 1] === '*') { readBlockComment(); continue; }
    push(c);
    i++;
  }
  return out;
}

function removeTrailingCommas(text) {
  let out = '';
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '"' || c === "'") {
      out += c;
      i++;
      while (i < n) {
        const d = text[i];
        out += d;
        i++;
        if (d === '\\' && i < n) { out += text[i]; i++; continue; }
        if (d === c) break;
      }
      continue;
    }
    if (c === ',') {
      let j = i + 1;
      while (j < n && /[ \t\r\n]/.test(text[j])) j++;
      if (text[j] === '}' || text[j] === ']') {
        i++;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

function parseJsonc(text) {
  const s = removeTrailingCommas(stripJsComments(String(text).replace(/^\uFEFF/, '')));
  return JSON.parse(s);
}

function lineOf(text, index) {
  let n = 1;
  const end = Math.max(0, Math.min(index, text.length));
  for (let i = 0; i < end; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

module.exports = { stripJsComments, removeTrailingCommas, parseJsonc, lineOf };
