'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scan } = require('../lib/scan');

test('行注释 // 之后的发现项行号不偏移；#ifdef VUE2 区块仍能跳过', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mig-'));
  fs.writeFileSync(path.join(dir, 'manifest.json'), '{ "vueVersion": "3" }');
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  const lines = [
    '// comment one',
    '// comment two',
    'const a = 1 // trailing',
    '/* block',
    '   block */',
    'const app = new Vue({})',
    '// #ifdef VUE2',
    'const b = new Vue({})',
    '// #endif',
    'Vue.prototype.$x = 1',
    '',
  ];
  fs.writeFileSync(path.join(dir, 'main.js'), lines.join('\n'));
  const r = scan(dir);
  const got = r.findings.map((f) => f.id + ':' + f.line).sort();
  assert.deepEqual(got, ['MIG001:6', 'MIG002:10']);
});
