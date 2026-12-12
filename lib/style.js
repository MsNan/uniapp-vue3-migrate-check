'use strict';

const path = require('path');

/** 独立样式文件：只跑 MIG013，不跑 JS / 模板规则。 */
const STYLE_EXT = new Set(['.scss', '.sass', '.css', '.less', '.styl', '.stylus']);

function isStyleFile(rel) {
  return STYLE_EXT.has(path.extname(rel).toLowerCase());
}

/**
 * .vue / .nvue 里的 <style ...> 区块（任意 lang）。
 * 返回 [{ text, offset, lineComments }]，offset 是区块内容在整个文件里的起始下标。
 */
function styleSections(source) {
  const sections = [];
  const openRe = /<style\b([^>]*)>/gi;
  let m;
  while ((m = openRe.exec(source))) {
    if (m[0].endsWith('/>')) continue;
    const contentStart = m.index + m[0].length;
    const closeRe = /<\/style\s*>/gi;
    closeRe.lastIndex = contentStart;
    const c = closeRe.exec(source);
    const end = c ? c.index : source.length;
    const langM = /\blang\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[1] || '');
    const lang = (langM ? (langM[1] || langM[2] || langM[3] || '') : 'css').toLowerCase();
    sections.push({ text: source.slice(contentStart, end), offset: contentStart, lineComments: lineCommentsFor(lang) });
    openRe.lastIndex = c ? c.index + c[0].length : source.length;
  }
  return sections;
}

/** 支持 // 行注释的预处理器：scss / sass / less / stylus。普通 css 里 // 不是注释。 */
function lineCommentsFor(langOrExt) {
  return /^(scss|sass|less|styl|stylus)$/.test(String(langOrExt).toLowerCase().replace(/^\./, ''));
}

/**
 * 去掉样式注释：块注释 /* ... *\/ 换成空格，保留换行，长度和行号不变。
 * lineComments 为 true 时，// 到行尾也当注释（url(...) 里、字符串里、紧跟在 ':' 后面的 // 不算）。
 * 字符串（'...' / "..."）里的内容原样保留。
 */
function stripStyleComments(text, lineComments) {
  const n = text.length;
  const out = new Array(n);
  const blank = (from, to) => { for (let k = from; k < to; k++) out[k] = text[k] === '\n' ? '\n' : ' '; };
  let i = 0;
  while (i < n) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '*') {
      let j = text.indexOf('*/', i + 2);
      j = j < 0 ? n : j + 2;
      blank(i, j);
      i = j;
      continue;
    }
    if (lineComments && c === '/' && text[i + 1] === '/' && text[i - 1] !== ':') {
      let j = text.indexOf('\n', i);
      if (j < 0) j = n;
      blank(i, j);
      i = j;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && text[j] !== c && text[j] !== '\n') { if (text[j] === '\\') j++; j++; }
      if (j < n && text[j] === c) j++;
      for (let k = i; k < Math.min(j, n); k++) out[k] = text[k];
      i = j;
      continue;
    }
    if ((c === 'u' || c === 'U') && /^url\(/i.test(text.slice(i, i + 4)) && !/[\w-]/.test(text[i - 1] || '')) {
      let j = i + 4;
      while (j < n && text[j] !== ')' && text[j] !== '\n') j++;
      if (j < n && text[j] === ')') j++;
      for (let k = i; k < j; k++) out[k] = text[k];
      i = j;
      continue;
    }
    out[i] = c;
    i++;
  }
  return out.join('');
}

module.exports = { STYLE_EXT, isStyleFile, styleSections, lineCommentsFor, stripStyleComments };
