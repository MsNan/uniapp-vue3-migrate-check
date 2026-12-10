'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('SKILL.md 含 name / description frontmatter，并说明如何运行', () => {
  const text = fs.readFileSync(path.join(__dirname, '..', 'skills', 'uniapp-vue3-migrate-check', 'SKILL.md'), 'utf8');
  assert.match(text, /^---\r?\n/);
  assert.match(text, /name:\s*uniapp-vue3-migrate-check/);
  assert.match(text, /description:/);
  assert.match(text, /npx -y github:MsNan\/uniapp-vue3-migrate-check/);
  assert.match(text, /MIG001/);
});
