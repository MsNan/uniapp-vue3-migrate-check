'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { spawnSync } = require('node:child_process');

const cli = path.join(__dirname, '..', 'bin', 'cli.js');
const fx = (n) => path.join(__dirname, 'fixtures', n);
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('CLI：clean-app 退出 0，bad-app 退出 1，vue2-app 默认 0、--strict 为 1', () => {
  assert.equal(run(fx('clean-app')).status, 0);
  assert.equal(run(fx('bad-app')).status, 1);
  assert.equal(run(fx('vue2-app')).status, 0);
  assert.equal(run(fx('vue2-app'), '--strict').status, 1);
});

test('CLI：--json 结构，--disable，--rules，错误参数退出 2', () => {
  const j = JSON.parse(run(fx('bad-app'), '--json').stdout);
  assert.equal(j.vueVersion, 3);
  assert.ok(Array.isArray(j.findings) && j.findings.length > 0);
  assert.ok(j.summary.error > 0);
  const all = Object.keys(require('../lib/rules').RULES).join(',');
  const dis = JSON.parse(run(fx('bad-app'), '--json', '--disable', all).stdout);
  assert.equal(dis.findings.length, 0);
  const rules = run('--rules');
  assert.equal(rules.status, 0);
  assert.match(rules.stdout, /MIG001/);
  assert.match(rules.stdout, /migration-to-vue3/);
  assert.equal(run('--disable', 'MIG999').status, 2);
  assert.equal(run('/nonexistent-dir-xyz').status, 2);
  assert.equal(run('--nope').status, 2);
});
