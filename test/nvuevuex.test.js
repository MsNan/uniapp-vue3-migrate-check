'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scan } = require('../lib/scan');
const nv = require('../lib/nvuevuex');
const { RULES } = require('../lib/rules');

const fx = (n) => path.join(__dirname, 'fixtures', n);

function tmpProject(vueVersion, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-nvuevuex-'));
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{ "vueVersion": "' + vueVersion + '" }');
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

const mig015 = (r) => r.findings.filter((f) => f.id === 'MIG015');

const nvueWithMap = (body) => '<template>\n  <list><cell /></list>\n</template>\n<script>\n' + body + '\n</script>\n';
const mainReturnApp = [
  "import App from './App'",
  "import { createSSRApp } from 'vue'",
  'export function createApp() {',
  '  const app = createSSRApp(App)',
  '  return {',
  '    app',
  '  }',
  '}',
  '',
].join('\n');

test('MIG015：bad-app 的 nvue 用了 mapState，main.js 还是 Vue 2 入口（没有 createApp），报在 main.js', () => {
  const hits = mig015(scan(fx('bad-app')));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].file, 'main.js');
  assert.equal(hits[0].severity, 'error');
  assert.match(hits[0].message, /pages\/nvue\/list\.nvue:15/);
  assert.match(hits[0].message, /没有 createApp/);
});

test('MIG015：vue2-app 的 nvue 用了 Vuex.mapGetters，记为警告（迁移待办）', () => {
  const hits = mig015(scan(fx('vue2-app')));
  assert.equal(hits.length, 1);
  assert.equal(hits[0].severity, 'warn');
  assert.match(hits[0].message, /pages\/nvue\/list\.nvue:12/);
});

test('MIG015：clean-app 的 nvue 用了 mapState，但 createApp 返回 { app, Vuex }，不报', () => {
  const r = scan(fx('clean-app'));
  assert.deepEqual(mig015(r), []);
  assert.deepEqual(r.summary, { error: 0, warn: 0, info: 0 });
});

test('MIG015：Vue 3 项目 createApp 只 return { app } 时报在 return 那一行；return { app, Vuex } 不报', () => {
  const nvue = nvueWithMap("import { mapState } from 'vuex'\nexport default { computed: { ...mapState(['a']) } }");
  const bad = tmpProject(3, { 'main.js': mainReturnApp, 'pages/n.nvue': nvue });
  const hits = mig015(scan(bad));
  assert.deepEqual(hits.map((f) => f.file + ':' + f.line), ['main.js:5']);
  assert.match(hits[0].message, /返回值里没有 Vuex/);

  const good = tmpProject(3, {
    'main.js': mainReturnApp.replace('    app\n', '    app,\n    Vuex\n'),
    'pages/n.nvue': nvue,
  });
  assert.deepEqual(mig015(scan(good)), []);

  const goodKey = tmpProject(3, {
    'src/main.js': mainReturnApp.replace('    app\n', "    app,\n    'Vuex': VuexLib\n"),
    'pages/n.nvue': nvue,
  });
  assert.deepEqual(mig015(scan(goodKey)), []);
});

test('MIG015：别名导入、命名空间导入、require 写法都能识别；没从 vuex 导入的同名函数、.vue 文件、字符串和注释里的写法不报', () => {
  const main = mainReturnApp;
  const alias = tmpProject(3, {
    'main.js': main,
    'pages/a.nvue': nvueWithMap("import { mapActions as ma } from 'vuex'\nexport default { methods: { ...ma(['x']) } }"),
  });
  assert.equal(mig015(scan(alias)).length, 1);

  const ns = tmpProject(3, {
    'main.js': main,
    'pages/a.nvue': nvueWithMap("import * as store from 'vuex'\nexport default { computed: { ...store.mapGetters(['x']) } }"),
  });
  assert.equal(mig015(scan(ns)).length, 1);

  const req = tmpProject(2, {
    'main.js': main,
    'pages/a.nvue': nvueWithMap("const { mapMutations } = require('vuex')\nexport default { methods: { ...mapMutations(['x']) } }"),
  });
  assert.equal(mig015(scan(req)).length, 1);

  const notVuex = tmpProject(3, {
    'main.js': main,
    'pages/a.nvue': nvueWithMap("import { mapState } from './my-helpers'\nexport default { computed: { ...mapState(['a']) } }"),
    'pages/b.nvue': nvueWithMap("import { mapState } from 'vuex'\nconst tip = 'mapState()'\n// mapState()\nexport default {}"),
    'pages/c.vue': nvueWithMap("import { mapState } from 'vuex'\nexport default { computed: { ...mapState(['a']) } }"),
    'pages/d.nvue': nvueWithMap("import { createStore } from 'vuex'\nexport default {}"),
  });
  assert.deepEqual(mig015(scan(notVuex)), []);
});

test('MIG015：#ifdef VUE2 里的 map 调用、nvue 行上的 migrate-check-ignore、main.js 里的 migrate-check-ignore、--disable MIG015 都不报', () => {
  const main = mainReturnApp;
  const ifdef = tmpProject(3, {
    'main.js': main,
    'pages/a.nvue': nvueWithMap("import { mapState } from 'vuex'\nexport default {\n  computed: {\n    // #ifdef VUE2\n    ...mapState(['a']),\n    // #endif\n  }\n}"),
  });
  assert.deepEqual(mig015(scan(ifdef)), []);

  const ignNvue = tmpProject(3, {
    'main.js': main,
    'pages/a.nvue': nvueWithMap("import { mapState } from 'vuex'\nexport default { computed: {\n  // migrate-check-ignore\n  ...mapState(['a'])\n} }"),
  });
  assert.deepEqual(mig015(scan(ignNvue)), []);

  const ignMain = tmpProject(3, {
    'main.js': '// migrate-check-ignore\n' + main,
    'pages/a.nvue': nvueWithMap("import { mapState } from 'vuex'\nexport default { computed: { ...mapState(['a']) } }"),
  });
  assert.deepEqual(mig015(scan(ignMain)), []);

  const dis = tmpProject(3, {
    'main.js': main,
    'pages/a.nvue': nvueWithMap("import { mapState } from 'vuex'\nexport default { computed: { ...mapState(['a']) } }"),
  });
  assert.equal(mig015(scan(dis)).length, 1);
  assert.deepEqual(mig015(scan(dis, { disable: ['MIG015'] })), []);
});

test('MIG015：createApp 返回的不是对象字面量、或对象里有 ...展开时无法静态判断，不报；规则带官方出处', () => {
  const nvue = nvueWithMap("import { mapState } from 'vuex'\nexport default { computed: { ...mapState(['a']) } }");
  const unknown = tmpProject(3, {
    'main.js': "export function createApp() {\n  const app = createSSRApp(App)\n  const ret = { app }\n  return ret\n}\n",
    'pages/a.nvue': nvue,
  });
  assert.deepEqual(mig015(scan(unknown)), []);
  const spread = tmpProject(3, {
    'main.js': "export function createApp() {\n  const app = createSSRApp(App)\n  return { app, ...extra }\n}\n",
    'pages/a.nvue': nvue,
  });
  assert.deepEqual(mig015(scan(spread)), []);
  assert.equal(nv.analyzeCreateApp('export function createApp() { return { app, Vuex: 1 } }').status, 'returns-vuex');
  assert.equal(nv.analyzeCreateApp('export function createApp() { return { app, VuexOnly: 1 } }').status, 'missing-vuex');
  assert.ok(RULES.MIG015.sources.includes('https://uniapp.dcloud.net.cn/tutorial/migration-to-vue3.html'));
});
