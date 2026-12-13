'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { scan } = require('../lib/scan');
const d = require('../lib/detect');
const { vue2OnlyRanges, inRanges, vueSections } = require('../lib/sections');

const fx = (n) => path.join(__dirname, 'fixtures', n);
const ids = (r) => r.findings.map((f) => f.id + '@' + f.file + (f.line ? ':' + f.line : ''));

test('bad-app（Vue 3）报出全部 14 类规则，且都是错误', () => {
  const r = scan(fx('bad-app'));
  assert.equal(r.vueVersion, 3);
  const set = new Set(r.findings.map((f) => f.id));
  for (const id of ['MIG001', 'MIG002', 'MIG003', 'MIG004', 'MIG005', 'MIG006', 'MIG007', 'MIG008', 'MIG009', 'MIG010', 'MIG011', 'MIG012', 'MIG013', 'MIG014']) {
    assert.ok(set.has(id), '缺少 ' + id + '：' + ids(r).join(', '));
  }
  assert.ok(r.findings.every((f) => f.severity === 'error'));
  assert.equal(r.summary.warn, 0);
});

test('bad-app：vite.config.js 的 CommonJS 不报；#ifdef VUE2 里的过滤器不报；|| 不当过滤器；<slot name> 不报', () => {
  const r = scan(fx('bad-app'));
  assert.ok(!r.findings.some((f) => f.file === 'vite.config.js'));
  const idx = r.findings.filter((f) => f.id === 'MIG005');
  assert.equal(idx.length, 2, JSON.stringify(idx));
  assert.ok(!r.findings.some((f) => (f.snippet || '').includes('legacy')));
  assert.ok(!r.findings.some((f) => (f.snippet || '').includes('commented')));
  assert.ok(!r.findings.some((f) => f.id === 'MIG006' && (f.snippet || '').startsWith('<slot')));
});

test('clean-app（Vue 3）没有任何发现', () => {
  const r = scan(fx('clean-app'));
  assert.equal(r.vueVersion, 3);
  assert.deepEqual(r.summary, { error: 0, warn: 0, info: 0 });
});

test('vue2-app：同样的写法记为警告，退出不算错误', () => {
  const r = scan(fx('vue2-app'));
  assert.equal(r.vueVersion, 2);
  assert.equal(r.summary.error, 0);
  assert.ok(r.summary.warn >= 4);
  assert.ok(r.findings.every((f) => f.severity === 'warn'));
});

test('MIG012：bad-app 的 store/index.js 报 new Vuex.Store 与 Vue.use(Vuex)，#ifdef VUE2 里的不报', () => {
  const r = scan(fx('bad-app'));
  const hits = r.findings.filter((f) => f.id === 'MIG012');
  assert.deepEqual(hits.map((f) => f.file + ':' + f.line).sort(), ['store/index.js:3', 'store/index.js:4'], JSON.stringify(hits));
  assert.ok(hits.every((f) => f.severity === 'error'));
});

test('MIG012：createStore / app.use(store) / 其他插件的 Vue.use 不报', () => {
  assert.equal(d.findVuexVue2("import { createStore } from 'vuex'\nconst store = createStore({})\napp.use(store)").length, 0);
  assert.equal(d.findVuexVue2('Vue.use(uView); Vue.use(VueRouter); myVue.use(Vuex)').length, 0);
  assert.equal(d.findVuexVue2('Vue.use(Vuex)').length, 1);
  assert.equal(d.findVuexVue2('new Vuex.Store({})').length, 1);
  assert.equal(d.findVuexVue2('Vuex.Store').length, 0);
});

test('模板过滤器：|| 和字符串里的 | 不算', () => {
  assert.equal(d.findTemplateFilters('<text>{{ a || b }}</text>').length, 0);
  assert.equal(d.findTemplateFilters("<text>{{ 'a|b' }}</text>").length, 0);
  assert.equal(d.findTemplateFilters('<text>{{ price | currency }}</text>').length, 1);
  assert.equal(d.findTemplateFilters('<text>{{ price | currency | upper }}</text>').length, 1);
});

test('slot：v-slot / # / <slot> 不报，slot="x" 报', () => {
  assert.equal(d.findLegacySlot('<template v-slot:header></template><template #footer></template><slot name="a"></slot>').length, 0);
  assert.equal(d.findLegacySlot('<view slot="header"></view>').length, 1);
});

test('.native 报，普通事件不报', () => {
  assert.equal(d.findNativeModifier('<card @click.native="f"></card><card v-on:tap.native="g"></card>').length, 2);
  assert.equal(d.findNativeModifier('<card @click="f"></card><card @click.nativeX="f"></card>').length, 0);
});

test('v-if 与 v-for 同一元素', () => {
  assert.equal(d.findVIfWithVFor('<view v-for="i in l" v-if="i.ok"></view>').length, 1);
  assert.equal(d.findVIfWithVFor('<template v-for="i in l"><view v-if="i.ok"></view></template>').length, 0);
});

test('生命周期：选项写法报，字符串和属性不报', () => {
  assert.equal(d.findDestroyedLifecycle('export default { destroyed() {}, beforeDestroy: function () {} }').length, 2);
  assert.equal(d.findDestroyedLifecycle("destroyed() {").length, 1);
});

test('$mp：$scope、$mpXxx 不报', () => {
  assert.equal(d.findDollarMp('this.$mp.query; vm.$mp').length, 2);
  assert.equal(d.findDollarMp('this.$scope; this.$mpXxx').length, 0);
});

test('CommonJS：require.resolve 和 foo.require( 不报', () => {
  assert.equal(d.findCommonJs("const a = require('x'); module.exports = a; exports.b = 1").length, 3);
  assert.equal(d.findCommonJs("require.resolve('x'); foo.require('y'); import z from 'z'").length, 0);
});

test('Vue 2 条件编译区块', () => {
  const text = "X0\n// #ifdef VUE2\nX1\n// #endif\nX2\n<!-- #ifndef VUE3 -->\nX3\n<!-- #endif -->\n";
  const ranges = vue2OnlyRanges(text);
  assert.equal(ranges.length, 2);
  assert.ok(inRanges(ranges, text.indexOf('X1')));
  assert.ok(inRanges(ranges, text.indexOf('X3')));
  assert.ok(!inRanges(ranges, text.indexOf('X2')));
  assert.ok(!inRanges(ranges, 0));
});

test('vueSections 处理嵌套 template', () => {
  const sfc = '<template><view><template v-if="a"><text>x</text></template></view></template>\n<script>export default {}<\/script>';
  const secs = vueSections(sfc);
  assert.equal(secs.length, 2);
  assert.ok(secs[0].text.includes('<text>x</text>'));
  assert.equal(secs[1].type, 'script');
});
