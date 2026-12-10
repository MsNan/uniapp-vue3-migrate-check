'use strict';

const { stripJsComments, lineOf } = require('./jsonc');

/**
 * 把 .vue 文件拆成顶层 <template> / <script> / <style> 区块。
 * 返回 { type, text, offset }，offset 是区块内容在整个文件里的起始下标（用来换算行号）。
 * 顶层 template 里可能嵌套 <template v-if>，所以按同名标签配对计数，而不是遇到第一个闭合就停。
 */
function vueSections(source) {
  const sections = [];
  const openRe = /<(template|script|style)\b[^>]*>/gi;
  let m;
  while ((m = openRe.exec(source))) {
    const type = m[1].toLowerCase();
    const contentStart = m.index + m[0].length;
    if (m[0].endsWith('/>')) continue;
    const pairRe = new RegExp('<(/?)' + type + '\\b[^>]*>', 'gi');
    pairRe.lastIndex = contentStart;
    let depth = 1;
    let end = source.length;
    let p;
    while ((p = pairRe.exec(source))) {
      if (p[1] === '/') {
        depth--;
        if (depth === 0) { end = p.index; break; }
      } else if (!p[0].endsWith('/>')) {
        depth++;
      }
    }
    sections.push({ type, text: source.slice(contentStart, end), offset: contentStart });
    openRe.lastIndex = end;
  }
  return sections;
}

/** HTML 注释换成空格，保留换行。 */
function stripHtmlComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, (s) => s.replace(/[^\n]/g, ' '));
}

/**
 * 条件编译里只在 Vue 2 生效的区块：#ifdef VUE2 / #ifndef VUE3。
 * 这些区块不会编进 Vue 3，里面的 Vue 2 写法不需要迁移，跳过。
 * 返回若干 [start, end) 区间（相对 text）。
 */
function vue2OnlyRanges(text) {
  const ranges = [];
  const stack = [];
  const lines = text.split('\n');
  let offset = 0;
  for (const rawLine of lines) {
    const line = rawLine.replace(/\r$/, '');
    const d = /^[ \t]*(?:\/\/|\/\*+|<!--)[ \t]*#(ifdef|ifndef|endif)\b(.*)$/.exec(line);
    if (d) {
      const kind = d[1];
      const expr = (d[2] || '').replace(/\*\/\s*$/, '').replace(/-->\s*$/, '').trim().toUpperCase();
      if (kind === 'endif') {
        const top = stack.pop();
        if (top && top.vue2Only && top.start >= 0) ranges.push([top.start, offset]);
      } else {
        const vue2Only = (kind === 'ifdef' && expr === 'VUE2') || (kind === 'ifndef' && expr === 'VUE3');
        stack.push({ vue2Only, start: offset + rawLine.length + 1 });
      }
    }
    offset += rawLine.length + 1;
  }
  return ranges;
}

function inRanges(ranges, index) {
  return ranges.some(([s, e]) => index >= s && index < e);
}

module.exports = { vueSections, stripHtmlComments, stripJsComments, vue2OnlyRanges, inRanges, lineOf };
