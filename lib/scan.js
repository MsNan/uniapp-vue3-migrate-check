'use strict';

const fs = require('fs');
const path = require('path');
const { stripJsComments, lineOf } = require('./jsonc');
const { vueSections, stripHtmlComments, vue2OnlyRanges, inRanges } = require('./sections');
const { isStyleFile, styleSections, lineCommentsFor, stripStyleComments } = require('./style');
const { detectVueVersion, looksLikeUniApp, hasRootIndexHtml } = require('./project');
const d = require('./detect');
const { RULES } = require('./rules');
const nv = require('./nvuevuex');

const DEFAULT_IGNORE_DIRS = ['node_modules', 'unpackage', 'dist', '.git', '.hbuilderx', '.idea', '.vscode', 'coverage', 'uni_modules', 'server', 'scripts', 'docs', 'cloudfunctions', 'uniCloud-aliyun', 'uniCloud-tcb'];
const CODE_EXT = new Set(['.js', '.mjs', '.ts', '.jsx', '.tsx', '.vue', '.nvue']);
const MAX_SIZE = 1024 * 1024;
const IGNORE_MARK = 'migrate-check-ignore';
const CONFIG_FILE_RE = /(^|[\\/])([\w.-]+\.)?config\.[cm]?[jt]s$|(^|[\\/])(vue|vite|babel|postcss|tailwind|uno|unocss|rollup|webpack)\.config\.[cm]?[jt]s$/i;

function walk(root, opts = {}) {
  const ignore = new Set(DEFAULT_IGNORE_DIRS);
  if (opts.includeUniModules) ignore.delete('uni_modules');
  const files = [];
  (function rec(dir) {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    ents.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!ignore.has(e.name)) rec(p);
      } else if (e.isFile()) files.push(p);
    }
  })(root);
  return files;
}

function ignoredLines(raw) {
  const set = new Set();
  raw.split('\n').forEach((l, i) => {
    if (l.includes(IGNORE_MARK)) { set.add(i + 1); set.add(i + 2); }
  });
  return set;
}

function posixRel(from, to) {
  return path.relative(from, to).split(path.sep).join('/');
}

function isConfigFile(rel) {
  return CONFIG_FILE_RE.test(rel);
}

/**
 * 代码片段：{ kind: 'template' | 'script', text, offset }，text 已去注释，offset 是相对整个文件的偏移。
 */
function codePieces(rel, raw) {
  const ext = path.extname(rel).toLowerCase();
  if (ext === '.vue' || ext === '.nvue') {
    const pieces = [];
    for (const s of vueSections(raw)) {
      if (s.type === 'template') pieces.push({ kind: 'template', text: stripHtmlComments(s.text), offset: s.offset });
      else if (s.type === 'script') pieces.push({ kind: 'script', text: stripJsComments(s.text), offset: s.offset });
    }
    return pieces;
  }
  return [{ kind: 'script', text: stripJsComments(raw), offset: 0 }];
}

const DEEP_MSG_HEAD = '样式里用了深度选择器 /deep/。官方迁移文档：Vue 3 默认使用 dart-sass，/deep/ 会报 "SassError: expected selector"。';

function scanFile(rel, raw, ctx, add, styleOnly = false) {
  const ignore = ignoredLines(raw);
  const vue2Only = vue2OnlyRanges(raw);
  const pieces = styleOnly ? [] : codePieces(rel, raw);
  const configFile = isConfigFile(rel);

  const emit = (id, absIndex, snippet, message) => {
    const line = lineOf(raw, absIndex);
    if (ignore.has(line)) return;
    if (inRanges(vue2Only, absIndex)) return;
    add(id, ctx.severity, rel, line, message, snippet);
  };

  // MIG013：.vue / .nvue 的 <style> 区块，或独立样式文件（整个文件）
  const ext = path.extname(rel).toLowerCase();
  let styles = [];
  if (styleOnly) styles = [{ text: raw, offset: 0, lineComments: lineCommentsFor(ext) }];
  else if (ext === '.vue' || ext === '.nvue') styles = styleSections(raw);
  for (const s of styles) {
    const text = stripStyleComments(s.text, s.lineComments);
    for (const h of d.findDeepSelector(text)) {
      emit('MIG013', s.offset + h.index, h.snippet, DEEP_MSG_HEAD + '改为 ::v-deep（或 :deep(...)）。');
    }
  }
  if (styleOnly) return;

  for (const p of pieces) {
    const abs = (i) => p.offset + i;
    if (p.kind === 'script') {
      for (const h of d.findVue2Entry(p.text)) emit('MIG001', abs(h.index), h.snippet, '这是 Vue 2 的入口写法。' + RULES.MIG001.fix);
      for (const h of d.findVuePrototype(p.text)) emit('MIG002', abs(h.index), h.snippet, 'Vue 3 没有 Vue.prototype。' + RULES.MIG002.fix);
      if (!configFile) {
        for (const h of d.findCommonJs(p.text)) emit('MIG004', abs(h.index), h.snippet, 'uni-app Vue 3（Vite）只支持 ES6 模块。' + RULES.MIG004.fix);
      }
      for (const h of d.findFiltersOption(p.text)) emit('MIG005', abs(h.index), h.snippet, '发现 filters 选项。' + RULES.MIG005.fix);
      for (const h of d.findDestroyedLifecycle(p.text)) emit('MIG008', abs(h.index), h.snippet, '发现 ' + h.snippet.split(/[\s(:]/)[0] + '。' + RULES.MIG008.fix);
      for (const h of d.findVuexVue2(p.text)) emit('MIG012', abs(h.index), h.snippet, '发现 Vuex 3 写法 ' + h.snippet.replace(/\s+/g, ' ') + '。官方迁移文档里 Vue 3 的 store 用 createStore 创建。' + RULES.MIG012.fix);
      for (const h of d.findDollarMp(p.text)) emit('MIG009', abs(h.index), h.snippet, '发现 this.$mp。' + RULES.MIG009.fix);
      if (ctx.vueVersion === 3) {
        for (const h of d.findVueAppEnv(p.text)) emit('MIG011', abs(h.index), h.snippet, 'Vue 3 项目的环境变量要用 VITE_ 前缀。' + RULES.MIG011.fix);
      }
    } else {
      for (const h of d.findTemplateFilters(p.text)) emit('MIG005', abs(h.index), h.snippet, '模板插值里用了过滤器。' + RULES.MIG005.fix);
      for (const h of d.findLegacySlot(p.text)) emit('MIG006', abs(h.index), h.snippet, '元素上用了 slot="..." 指定插槽。官方：Vue 3 将不支持 slot="xxx" 的用法，请使用 v-slot:xxx。');
      for (const h of d.findNativeModifier(p.text)) emit('MIG007', abs(h.index), h.snippet, '用了 .native 修饰符，' + RULES.MIG007.fix);
      for (const h of d.findVIfWithVFor(p.text)) emit('MIG010', abs(h.index), h.snippet, '同一元素上同时有 v-if 和 v-for。' + RULES.MIG010.fix);
      for (const h of d.findRecycleList(p.text)) emit('MIG014', abs(h.index), h.snippet, '模板里用了 <' + h.snippet.slice(1).split(/[\s>]/)[0] + '>。官方迁移文档：vue3 nvue 暂不支持 recycle-list 组件（recycle-list 是 App 端 nvue 专用组件）。');
    }
  }
}

function scanEnvFiles(root, ctx, add) {
  if (ctx.vueVersion !== 3) return 0;
  let n = 0;
  let ents = [];
  try { ents = fs.readdirSync(root); } catch { return 0; }
  for (const name of ents.sort()) {
    if (!/^\.env(\.[\w.-]+)?$/.test(name)) continue;
    const p = path.join(root, name);
    let raw;
    try { if (!fs.statSync(p).isFile()) continue; raw = fs.readFileSync(p, 'utf8'); } catch { continue; }
    n++;
    raw.split('\n').forEach((line, i) => {
      const m = /^\s*(?:export\s+)?(VUE_APP_[A-Z0-9_]+)\s*=/.exec(line);
      if (m) add('MIG011', ctx.severity, name, i + 1, 'Vue 3 项目的 .env 变量要用 VITE_ 前缀（例如 ' + m[1].replace(/^VUE_APP_/, 'VITE_') + '），代码里用 import.meta.env 读取。', m[1]);
    });
  }
  return n;
}

/**
 * MIG015：有 .nvue 用了 Vuex 的 map 辅助方法时，检查 main.js（或 src/main.js、main.ts 等）的 createApp 返回值里有没有 Vuex。
 * 没有 createApp（还是 Vue 2 入口）也报，提示迁移到 createApp 时要 return Vuex。
 * 返回值不是对象字面量、或对象里有 ...展开时无法静态判断，不报。main.js 里写了 migrate-check-ignore 不报。
 * 返回计入 filesScanned 的 main 文件数（main 已作为代码文件扫过时不重复计）。
 */
function checkNvueVuex(root, ctx, uses, add) {
  if (uses.length === 0 || disableHas(ctx, 'MIG015')) return 0;
  let mainRel = null;
  for (const name of ['main.js', 'main.ts', path.join('src', 'main.js'), path.join('src', 'main.ts')]) {
    const f = path.join(root, name);
    try { if (fs.existsSync(f) && fs.statSync(f).isFile()) { mainRel = name.split(path.sep).join('/'); break; } } catch { /* ignore */ }
  }
  const where = uses.map((u) => u.rel + ':' + u.line).filter((v, i, a) => a.indexOf(v) === i);
  const shown = where.slice(0, 3).join('、') + (where.length > 3 ? ' 等 ' + where.length + ' 处' : '');
  const head = 'nvue 里用了 Vuex 的 map 辅助方法（' + shown + '）。官方迁移文档：在 Vue3 中，如果 nvue 使用了 Vuex 的相关 API，需要在 main.js 的 createApp 的返回值中 return 一下 Vuex。';
  if (!mainRel) {
    add('MIG015', ctx.severity, uses[0].rel, uses[0].line, head + '没有找到 main.js。' + RULES.MIG015.fix, null);
    return 0;
  }
  let raw;
  try { raw = fs.readFileSync(path.join(root, mainRel), 'utf8'); } catch { return 0; }
  if (raw.includes(IGNORE_MARK)) return 0;
  const a = nv.analyzeCreateApp(stripJsComments(raw));
  if (a.status === 'missing-vuex') {
    add('MIG015', ctx.severity, mainRel, lineOf(raw, a.index), head + '这里 createApp 的返回值里没有 Vuex。' + RULES.MIG015.fix, null);
  } else if (a.status === 'no-create-app') {
    add('MIG015', ctx.severity, mainRel, 1, head + '这里没有 createApp（可能还是 Vue 2 入口）；迁移到 Vue 3 的 createApp 时，返回值里要加上 Vuex。' + RULES.MIG015.fix, null);
  }
  return 0;
}

function disableHas(ctx, id) {
  return Boolean(ctx.disable && ctx.disable.has(id));
}

function scan(dir, opts = {}) {
  const root = path.resolve(dir);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error('目录不存在或不是文件夹：' + dir);
  }
  const detected = detectVueVersion(root);
  const uniApp = looksLikeUniApp(root);
  const severity = detected.version === 3 ? 'error' : 'warn';
  const ctx = { vueVersion: detected.version, severity, disable: new Set(opts.disable || []) };
  const disable = new Set(opts.disable || []);
  const findings = [];
  const add = (id, sev, file, line, message, snippet) => {
    if (disable.has(id) || !RULES[id]) return;
    const f = { id, rule: RULES[id].name, severity: sev, file, line, message };
    if (snippet) f.snippet = snippet;
    findings.push(f);
  };

  let filesScanned = 0;
  const nvueMapUses = []; // MIG015：.nvue 脚本里 Vuex map 辅助方法的调用 { rel, line }
  for (const abs of walk(root, opts)) {
    const rel = posixRel(root, abs);
    const ext = path.extname(abs).toLowerCase();
    const styleOnly = isStyleFile(rel);
    if (!CODE_EXT.has(ext) && !styleOnly) continue;
    if (abs.endsWith('.d.ts')) continue;
    if (/\.min\.(js|mjs|cjs)$/.test(abs)) continue;
    let raw;
    try {
      if (fs.statSync(abs).size > MAX_SIZE) continue;
      raw = fs.readFileSync(abs, 'utf8');
    } catch { continue; }
    filesScanned++;
    scanFile(rel, raw, ctx, add, styleOnly);
    if (ext === '.nvue') {
      const ignore = ignoredLines(raw);
      const vue2Only = vue2OnlyRanges(raw);
      for (const piece of codePieces(rel, raw)) {
        if (piece.kind !== 'script') continue;
        for (const h of nv.findNvueVuexMaps(piece.text)) {
          const at = piece.offset + h.index;
          const line = lineOf(raw, at);
          if (ignore.has(line) || inRanges(vue2Only, at)) continue;
          nvueMapUses.push({ rel, line });
        }
      }
    }
  }
  filesScanned += checkNvueVuex(root, ctx, nvueMapUses, add);
  filesScanned += scanEnvFiles(root, ctx, add);

  if (uniApp && !hasRootIndexHtml(root)) {
    add('MIG003', severity, 'index.html', null, '项目根目录没有 index.html。官方：迁移到 Vue 3 时，项目根目录必需创建 index.html 文件。', null);
  }

  findings.sort((a, b) => {
    const f = (a.file || '').localeCompare(b.file || '');
    if (f) return f;
    const l = (a.line || 0) - (b.line || 0);
    if (l) return l;
    return a.id.localeCompare(b.id);
  });

  const summary = { error: 0, warn: 0, info: 0 };
  for (const f of findings) summary[f.severity]++;

  return {
    root,
    uniApp,
    vueVersion: detected.version,
    vueVersionReason: detected.reason,
    filesScanned,
    summary,
    findings,
  };
}

module.exports = { scan, isConfigFile };
