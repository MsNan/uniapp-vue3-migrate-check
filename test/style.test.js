'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scan } = require('../lib/scan');
const d = require('../lib/detect');
const { stripStyleComments, styleSections, isStyleFile } = require('../lib/style');

const fx = (n) => path.join(__dirname, 'fixtures', n);

function tmpProject(vueVersion, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-style-'));
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{ "vueVersion": "' + vueVersion + '" }');
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

test('MIG013：bad-app 报页面 <style lang="scss"> 和独立 .scss 里的 /deep/，注释、#ifdef VUE2、migrate-check-ignore 里的不报', () => {
  const r = scan(fx('bad-app'));
  const hits = r.findings.filter((f) => f.id === 'MIG013');
  assert.deepEqual(hits.map((f) => f.file + ':' + f.line).sort(), ['pages/index/index.vue:34', 'styles/common.scss:2'], JSON.stringify(hits));
  assert.ok(hits.every((f) => f.severity === 'error'));
  assert.ok(hits.every((f) => f.message.includes('::v-deep')));
});

test('MIG013：clean-app 的 ::v-deep / :deep() / >>> / 注释 / url 不报', () => {
  const r = scan(fx('clean-app'));
  assert.deepEqual(r.summary, { error: 0, warn: 0, info: 0 });
});

test('MIG013：vue2-app 的 /deep/ 记为警告', () => {
  const r = scan(fx('vue2-app'));
  const hits = r.findings.filter((f) => f.id === 'MIG013');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].severity, 'warn');
});

test('MIG013：独立样式文件只跑 MIG013，不跑 JS 规则；.css/.less/.styl 也检查', () => {
  const dir = tmpProject(3, {
    'styles/a.css': "const x = require('y')\n.a /deep/ .b {}\n",
    'styles/b.less': '.a /deep/ .b {}\n',
    'styles/c.styl': '.a /deep/ .b {}\n',
    'styles/d.sass': '.a\n  /deep/ .b\n    color: red\n',
    'styles/e.stylus': 'module.exports = 1\n',
  });
  const r = scan(dir);
  assert.deepEqual(r.findings.map((f) => f.id + '@' + f.file + ':' + f.line).sort(), [
    'MIG013@styles/a.css:2', 'MIG013@styles/b.less:1', 'MIG013@styles/c.styl:1', 'MIG013@styles/d.sass:2',
  ]);
});

test('MIG013：.nvue 的 <style> 也检查；<script> 里的字符串 /deep/ 不报', () => {
  const dir = tmpProject(3, {
    'pages/a.nvue': '<template><view /></template>\n<script>\nconst s = "/deep/"\n</script>\n<style>\n.a /deep/ .b {}\n</style>\n',
  });
  const r = scan(dir);
  assert.deepEqual(r.findings.map((f) => f.id + ':' + f.line), ['MIG013:6']);
});

test('MIG013：上一行 migrate-check-ignore 和 /* #ifndef VUE3 */ 区块跳过', () => {
  const dir = tmpProject(3, {
    'uni.scss': '/* migrate-check-ignore */\n.a /deep/ .b {}\n.c /deep/ .d {}\n/* #ifndef VUE3 */\n.e /deep/ .f {}\n/* #endif */\n.g /deep/ .h {}\n',
  });
  const r = scan(dir);
  assert.deepEqual(r.findings.map((f) => f.line), [3, 7]);
});

test('findDeepSelector：只认字面 /deep/，字符串和 url(...) 里的不算', () => {
  assert.equal(d.findDeepSelector('.a /deep/ .b {}').length, 1);
  assert.equal(d.findDeepSelector('.a ::v-deep .b {} .a :deep(.b) {} .a >>> .b {} .x /deep .y {}').length, 0);
  assert.equal(d.findDeepSelector('.a { content: "/deep/"; } .b { content: \'/deep/\'; }').length, 0);
  assert.equal(d.findDeepSelector('.a { background: url(/deep/a.png) } .b { background: url("/deep/b.png") }').length, 0);
});

test('stripStyleComments：块注释换空格保留换行；scss 的 // 注释去掉，但不破坏 url(http://...) 和字符串', () => {
  const t = '.a{}\n/* c\n /deep/ */\n// /deep/\n.u{background:url(http://x.com//deep/a.png)} .s{content:"// /deep/"}\n';
  const r = stripStyleComments(t, true);
  assert.equal(r.length, t.length);
  assert.equal(r.split('\n').length, t.split('\n').length);
  assert.ok(!r.includes('/deep/ */'));
  assert.ok(r.includes('url(http://x.com//deep/a.png)'));
  assert.ok(r.includes('"// /deep/"'));
  assert.equal(d.findDeepSelector(r).length, 0);
  // 普通 css 里 // 不是注释
  assert.equal(d.findDeepSelector(stripStyleComments('// .a /deep/ .b {}', false)).length, 1);
});

test('styleSections：识别 lang，自闭合 <style/> 跳过', () => {
  const secs = styleSections('<style/>\n<style lang="scss" scoped>\n.x{}\n</style>\n<style>\n</style>');
  assert.equal(secs.length, 2);
  assert.equal(secs[0].lineComments, true);
  assert.equal(secs[1].lineComments, false);
  assert.equal(secs[0].text, '\n.x{}\n');
  assert.ok(isStyleFile('a/b.SCSS') && isStyleFile('x.styl') && !isStyleFile('x.js'));
});
