'use strict';

const { RULES } = require('./rules');

const ICON = { error: '✖ 错误', warn: '⚠ 警告', info: 'ℹ 提示' };

function versionLabel(v) {
  if (v === 3) return 'Vue 3（发现的 Vue 2 写法记为错误）';
  if (v === 2) return 'Vue 2（发现的写法记为迁移待办警告）';
  return '未知（发现的写法记为警告）';
}

function formatText(result, { color = false } = {}) {
  const c = (code, s) => (color ? '\u001b[' + code + 'm' + s + '\u001b[0m' : s);
  const paint = { error: (s) => c(31, s), warn: (s) => c(33, s), info: (s) => c(36, s) };
  const lines = [];
  lines.push('uniapp-vue3-migrate-check：' + result.root);
  lines.push('Vue 版本：' + versionLabel(result.vueVersion) + '，依据：' + result.vueVersionReason + '；扫描文件 ' + result.filesScanned + ' 个');
  lines.push('');
  if (!result.findings.length) {
    lines.push('没有发现官方迁移文档列出的 Vue 2 专有写法。（只做静态文本检查，不等于升级后一定能编译通过）');
  }
  for (const f of result.findings) {
    const loc = f.file ? f.file + (f.line ? ':' + f.line : '') : '(项目)';
    lines.push(paint[f.severity](ICON[f.severity]) + ' ' + f.id + ' ' + RULES[f.id].title);
    lines.push('   ' + loc);
    lines.push('   ' + f.message);
  }
  lines.push('');
  const s = result.summary;
  lines.push('合计：' + paint.error(s.error + ' 错误') + '，' + paint.warn(s.warn + ' 警告') + '，' + paint.info(s.info + ' 提示'));
  lines.push('规则依据：uniapp-vue3-migrate-check --rules；单行忽略：在该行或上一行写注释 migrate-check-ignore');
  return lines.join('\n');
}

function formatRules() {
  const lines = ['规则列表（依据链接为 DCloud 官方 uni-app Vue2 → Vue3 迁移文档，以及 Vue 3 迁移指南）', ''];
  for (const [id, r] of Object.entries(RULES)) {
    lines.push(id + '  ' + r.name + '  ' + r.title);
    lines.push('      改法：' + r.fix);
    for (const s of r.sources) lines.push('      ' + s);
  }
  return lines.join('\n');
}

module.exports = { formatText, formatRules };
