'use strict';

const fs = require('fs');
const path = require('path');
const { parseJsonc } = require('./jsonc');

function readJson(p) {
  try {
    if (!fs.existsSync(p) || !fs.statSync(p).isFile()) return null;
    return parseJsonc(fs.readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function firstExisting(root, names) {
  for (const n of names) {
    const p = path.join(root, n);
    try { if (fs.existsSync(p) && fs.statSync(p).isFile()) return p; } catch { /* ignore */ }
  }
  return null;
}

function vueMajorFromSpec(spec) {
  if (spec == null) return null;
  const cleaned = String(spec).trim()
    .replace(/^workspace:[*~]?/, '')
    .replace(/^npm:[^@]*@/, '')
    .replace(/^[~^>=<\s]+/, '');
  const m = cleaned.match(/^([0-9]+)/);
  if (!m) return null;
  const n = Number(m[1]);
  return n === 2 || n === 3 ? n : null;
}

/**
 * 判断项目的 Vue 版本。
 * 优先级：manifest.json 的 vueVersion > package.json 的 vue 依赖主版本 > @dcloudio/vite-plugin-uni（Vue 3 的 Vite 工程）。
 * 返回 { version: 2 | 3 | null, reason }
 */
function detectVueVersion(root) {
  const manifestPath = firstExisting(root, ['manifest.json', path.join('src', 'manifest.json')]);
  if (manifestPath) {
    const mf = readJson(manifestPath);
    const v = mf && mf.vueVersion;
    const rel = path.relative(root, manifestPath).split(path.sep).join('/');
    if (v == 3 || (typeof v === 'string' && /^3/.test(v.trim()))) return { version: 3, reason: rel + ' vueVersion=' + v };
    if (v == 2 || (typeof v === 'string' && /^2/.test(v.trim()))) return { version: 2, reason: rel + ' vueVersion=' + v };
  }
  const pkgPath = firstExisting(root, ['package.json']);
  if (pkgPath) {
    const pkg = readJson(pkgPath) || {};
    const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
    const major = vueMajorFromSpec(deps.vue);
    if (major) return { version: major, reason: 'package.json vue ' + deps.vue };
    if (deps['@dcloudio/vite-plugin-uni']) return { version: 3, reason: 'package.json 依赖 @dcloudio/vite-plugin-uni' };
  }
  return { version: null, reason: '未找到 manifest.json vueVersion 或 vue 依赖' };
}

function looksLikeUniApp(root) {
  return Boolean(firstExisting(root, [
    'manifest.json', path.join('src', 'manifest.json'),
    'pages.json', path.join('src', 'pages.json'),
  ]));
}

function hasRootIndexHtml(root) {
  return Boolean(firstExisting(root, ['index.html']));
}

module.exports = { detectVueVersion, looksLikeUniApp, hasRootIndexHtml, vueMajorFromSpec };
