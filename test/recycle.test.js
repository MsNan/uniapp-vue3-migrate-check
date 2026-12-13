'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scan } = require('../lib/scan');
const d = require('../lib/detect');
const { RULES } = require('../lib/rules');

const fx = (n) => path.join(__dirname, 'fixtures', n);

function tmpProject(vueVersion, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-recycle-'));
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{ "vueVersion": "' + vueVersion + '" }');
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

const mig014 = (r) => r.findings.filter((f) => f.id === 'MIG014');

test('MIG014：bad-app 的 nvue 页面报 <recycle-list>，行号和片段正确', () => {
  const hits = mig014(scan(fx('bad-app')));
  assert.deepEqual(hits.map((f) => f.file + ':' + f.line), ['pages/nvue/list.nvue:2']);
  assert.equal(hits[0].severity, 'error');
  assert.equal(hits[0].snippet, '<recycle-list for="(item, i) in longList" switch="type">');
  assert.match(hits[0].message, /暂不支持 recycle-list/);
});

test('MIG014：clean-app 的 list/cell、注释、recycle-list-item、class / 属性 / 文本 / script 字符串里的 recycle-list 不报', () => {
  const r = scan(fx('clean-app'));
  assert.deepEqual(mig014(r), []);
  assert.deepEqual(r.summary, { error: 0, warn: 0, info: 0 });
});

test('MIG014：vue2-app 的 <recycle-list> 记为警告（迁移待办）', () => {
  const hits = mig014(scan(fx('vue2-app')));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].severity, 'warn');
});

test('MIG014：RecycleList / 自闭合 / .vue 模板也报；#ifdef VUE2、#ifndef VUE3、migrate-check-ignore 不报', () => {
  const dir = tmpProject(3, {
    'pages/a.nvue': [
      '<template>',
      '  <RecycleList for="item in list" />',
      '  <!-- #ifdef VUE2 -->',
      '  <recycle-list for="item in list"></recycle-list>',
      '  <!-- #endif -->',
      '  <!-- #ifndef VUE3 -->',
      '  <recycle-list for="item in list" />',
      '  <!-- #endif -->',
      '  <!-- migrate-check-ignore -->',
      '  <recycle-list for="item in list" />',
      '  <recycleList for="item in list">',
      '  </recycleList>',
      '</template>',
    ].join('\n'),
    'pages/b.vue': '<template>\n  <recycle-list for="item in list" />\n</template>\n<script>\nconst t = "<recycle-list>"\n</script>\n',
    'pages/c.nvue': '<template>\n  <my-recycle-list />\n  <recycle-list-box></recycle-list-box>\n  <list><cell><recycle-list-item /></cell></list>\n</template>\n',
  });
  const hits = mig014(scan(dir));
  assert.deepEqual(hits.map((f) => f.file + ':' + f.line), ['pages/a.nvue:2', 'pages/a.nvue:11', 'pages/b.vue:2']);
});

test('MIG014：--disable MIG014 生效；规则带官方出处', () => {
  const r = scan(fx('bad-app'), { disable: ['MIG014'] });
  assert.deepEqual(mig014(r), []);
  assert.ok(RULES.MIG014.sources.includes('https://uniapp.dcloud.net.cn/tutorial/migration-to-vue3.html'));
  assert.deepEqual(d.findRecycleList('<recycle-list a=">" />').length, 1);
  assert.deepEqual(d.findRecycleList('</recycle-list>'), []);
});
