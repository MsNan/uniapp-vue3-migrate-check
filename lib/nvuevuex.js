'use strict';

/**
 * MIG015：nvue 里用了 Vuex 的 map 辅助方法，但 main.js 的 createApp 返回值里没有 Vuex。
 * 官方迁移文档「在 nvue 使用 Vuex」：在 Vue3 中，如果 nvue 使用了 Vuex 的相关 API，
 * 需要在 main.js 的 createApp 的返回值中 return 一下 Vuex；示例注释：如果 nvue 使用 vuex 的各种map工具方法时，必须 return Vuex。
 */

const MAP_HELPERS = ['mapState', 'mapGetters', 'mapMutations', 'mapActions'];
const MAP_RE = MAP_HELPERS.join('|');

/** 把字符串字面量的内容换成空格（保留引号和换行），避免字符串里的文字被当成代码。 */
function maskStrings(text) {
  return text.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\x60(?:\\.|[^\x60\\])*\x60/g, (s) => s[0] + s.slice(1, -1).replace(/[^\n]/g, ' ') + s[s.length - 1]);
}

/**
 * 找出 nvue 脚本里 Vuex map 辅助方法的调用。
 * 只认从 'vuex' 导入（或 require）的名字，含别名；以及默认导入 / 命名空间导入后的 Vuex.mapState(...)。
 * 输入的 script 已去掉注释。返回 [{ index, snippet }]。
 */
function findNvueVuexMaps(script) {
  const masked = maskStrings(script);
  const hits = [];
  const locals = new Map(); // 本地名 -> 原始 map 名
  const namespaces = new Set();
  let importsVuex = false;

  // import ... from 'vuex' / export ... from 'vuex'
  const importRe = /(?<![\w$.])(?:import|export)\s+([^;'"]*?)\s*from\s*(['"])vuex\2/g;
  let m;
  while ((m = importRe.exec(script))) {
    importsVuex = true;
    const clause = m[1];
    const def = /^\s*([A-Za-z_$][\w$]*)/.exec(clause);
    if (def && def[1] !== 'type') namespaces.add(def[1]);
    const ns = /\*\s*as\s+([A-Za-z_$][\w$]*)/.exec(clause);
    if (ns) namespaces.add(ns[1]);
    const named = /\{([\s\S]*?)\}/.exec(clause);
    if (named) {
      for (const part of named[1].split(',')) {
        const p = /^\s*(?:type\s+)?([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*$/.exec(part);
        if (p && MAP_HELPERS.includes(p[1])) locals.set(p[2] || p[1], p[1]);
      }
    }
  }
  // const { mapState } = require('vuex')（Vue 2 项目里可能有，MIG004 会另外报 CommonJS）
  const reqRe = /(?:const|let|var)\s+(\{[^}]*\}|[A-Za-z_$][\w$]*)\s*=\s*require\s*\(\s*(['"])vuex\2\s*\)/g;
  while ((m = reqRe.exec(script))) {
    importsVuex = true;
    if (m[1].startsWith('{')) {
      for (const part of m[1].slice(1, -1).split(',')) {
        const p = /^\s*([A-Za-z_$][\w$]*)(?:\s*:\s*([A-Za-z_$][\w$]*))?\s*$/.exec(part);
        if (p && MAP_HELPERS.includes(p[1])) locals.set(p[2] || p[1], p[1]);
      }
    } else {
      namespaces.add(m[1]);
    }
  }
  if (!importsVuex) return hits;

  for (const local of locals.keys()) {
    const re = new RegExp('(?<![\\w$])(?:(?<!\\.)|(?<=\\.\\.\\.))' + local.replace(/\$/g, '\\$') + '\\s*\\(', 'g');
    let c;
    while ((c = re.exec(masked))) hits.push({ index: c.index, snippet: local + '(' });
  }
  for (const ns of namespaces) {
    const re = new RegExp('(?<![\\w$])(?:(?<!\\.)|(?<=\\.\\.\\.))' + ns.replace(/\$/g, '\\$') + '\\s*\\.\\s*(' + MAP_RE + ')\\s*\\(', 'g');
    let c;
    while ((c = re.exec(masked))) hits.push({ index: c.index, snippet: ns + '.' + c[1] + '(' });
  }
  return hits.sort((a, b) => a.index - b.index);
}

/** 从 open（'{' 或 '(' 的下标）开始配对，返回对应闭合符的下标；找不到返回 -1。输入已去注释、字符串已遮蔽。 */
function matchPair(text, open) {
  const pairs = { '{': '}', '(': ')', '[': ']' };
  const close = pairs[text[open]];
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === text[open]) depth++;
    else if (c === close) { depth--; if (depth === 0) return i; }
  }
  return -1;
}

/** 按顶层逗号拆对象字面量内容（花括号内，不含外层花括号），返回 [{ text, index }]。 */
function splitTopLevel(body, base) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) { parts.push({ text: body.slice(start, i), index: base + start }); start = i + 1; }
  }
  parts.push({ text: body.slice(start), index: base + start });
  return parts;
}

/**
 * 分析 main.js（已去掉注释）。
 * 返回：
 *   { status: 'no-create-app' }                      没有 createApp 函数（例如还是 Vue 2 的 new Vue 入口）
 *   { status: 'returns-vuex', index }                 createApp 的某个 return { ... } 里有 Vuex（或 ...展开，无法静态判断，按不报处理）
 *   { status: 'unknown-return', index }               createApp 里有不是对象字面量的 return，无法静态判断
 *   { status: 'missing-vuex', index, returns: [...] } createApp 的 return 对象里都没有 Vuex
 * index 用于定位报告行。
 */
function analyzeCreateApp(mainText) {
  const masked = maskStrings(mainText);
  let declIndex;
  let bodyOpen = -1;
  const decl = /(?<![\w$.])function\s+createApp\s*\(/.exec(masked);
  const arrow = /(?<![\w$.])createApp\s*=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{/.exec(masked);
  if (decl) {
    declIndex = decl.index;
    const parenOpen = decl.index + decl[0].length - 1;
    const parenClose = matchPair(masked, parenOpen);
    if (parenClose < 0) return { status: 'unknown-return', index: decl.index };
    bodyOpen = masked.indexOf('{', parenClose);
  } else if (arrow) {
    declIndex = arrow.index;
    bodyOpen = arrow.index + arrow[0].length - 1;
  } else if (/(?<![\w$.])createApp\b/.test(masked)) {
    // 例如 createApp = () => ({ app }) 这类表达式体，或从别处导入，无法静态判断
    return { status: 'unknown-return', index: masked.search(/(?<![\w$.])createApp\b/) };
  } else {
    return { status: 'no-create-app' };
  }
  if (bodyOpen < 0) return { status: 'unknown-return', index: declIndex };
  const bodyClose = matchPair(masked, bodyOpen);
  const body = masked.slice(bodyOpen + 1, bodyClose < 0 ? masked.length : bodyClose);

  // 只看 createApp 函数体第一层的 return（嵌套函数里的 return 不算）
  const returns = [];
  let depth = 0;
  const retRe = /[{}()[\]]|(?<![\w$.])return\b/g;
  let m;
  while ((m = retRe.exec(body))) {
    const tok = m[0];
    if (tok === '{' || tok === '(' || tok === '[') depth++;
    else if (tok === '}' || tok === ')' || tok === ']') depth--;
    else if (depth === 0) returns.push(m.index);
  }
  if (returns.length === 0) return { status: 'missing-vuex', index: decl.index, returns: [] };

  let missing = null;
  for (const r of returns) {
    let j = r + 'return'.length;
    while (j < body.length && /\s/.test(body[j])) j++;
    if (body[j] !== '{') return { status: 'unknown-return', index: bodyOpen + 1 + r };
    const end = matchPair(body, j);
    const objBody = body.slice(j + 1, end < 0 ? body.length : end);
    const props = splitTopLevel(objBody, j + 1);
    const rawProps = splitTopLevel(mainText.slice(bodyOpen + 1 + j + 1, bodyOpen + 1 + (end < 0 ? body.length : end)), 0);
    let hasVuex = false;
    let hasSpread = false;
    for (const p of props) {
      const k = props.indexOf(p);
      const t = (rawProps[k] ? rawProps[k].text : p.text).trim();
      if (t.startsWith('...')) hasSpread = true;
      if (/^(?:Vuex\s*(?::|$)(?!=)|['"]Vuex['"]\s*:)/.test(t)) hasVuex = true;
    }
    if (hasVuex || hasSpread) return { status: 'returns-vuex', index: bodyOpen + 1 + r };
    if (!missing) missing = { index: bodyOpen + 1 + r, returns: [] };
    missing.returns.push(r);
  }
  return { status: 'missing-vuex', index: missing.index, returns: missing.returns };
}

module.exports = { findNvueVuexMaps, analyzeCreateApp, maskStrings, MAP_HELPERS };
