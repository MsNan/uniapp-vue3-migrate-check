'use strict';

/**
 * 各种 Vue 2 专有写法的定位。输入的 text 已经去掉注释（注释位置是空格，行号不变）。
 * 每个函数返回 [{ index, snippet }]，index 相对 text。
 */

function collect(text, re) {
  const out = [];
  let m;
  re.lastIndex = 0;
  while ((m = re.exec(text))) {
    if (m[0].length === 0) { re.lastIndex++; continue; }
    out.push({ index: m.index, snippet: m[0].trim().slice(0, 80) });
  }
  return out;
}

// MIG001：new Vue( / Vue.config.productionTip / xxx.mpType = 'app'
function findVue2Entry(text) {
  const hits = [];
  hits.push(...collect(text, /(?<![\w$.])new\s+Vue\s*\(/g));
  hits.push(...collect(text, /(?<![\w$.])Vue\.config\.productionTip\b/g));
  hits.push(...collect(text, /\.mpType\s*=\s*['"]app['"]/g));
  return hits.sort((a, b) => a.index - b.index);
}

// MIG002：Vue.prototype.xxx
function findVuePrototype(text) {
  return collect(text, /(?<![\w$.])Vue\.prototype\b/g);
}

// MIG004：CommonJS
function findCommonJs(text) {
  const hits = [];
  hits.push(...collect(text, /(?<![\w$.])require\s*\(\s*['"\x60]/g));
  hits.push(...collect(text, /(?<![\w$.])module\.exports\b/g));
  hits.push(...collect(text, /(?<![\w$.])exports\.[A-Za-z_$][\w$]*\s*=(?!=)/g));
  return hits.sort((a, b) => a.index - b.index);
}

// MIG005：filters 选项（组件选项里的 filters: { ... }）
function findFiltersOption(text) {
  return collect(text, /(?<![\w$.'"])filters\s*:\s*\{/g);
}

// MIG005：模板插值里的过滤器 {{ x | f }}
function findTemplateFilters(template) {
  const hits = [];
  const re = /\{\{([\s\S]*?)\}\}/g;
  let m;
  while ((m = re.exec(template))) {
    const body = m[1];
    let quote = null;
    for (let i = 0; i < body.length; i++) {
      const c = body[i];
      if (quote) {
        if (c === '\\') { i++; continue; }
        if (c === quote) quote = null;
        continue;
      }
      if (c === "'" || c === '"' || c === '\x60') { quote = c; continue; }
      if (c === '|') {
        if (body[i + 1] === '|') { i++; continue; }
        if (body[i - 1] === '|') continue;
        const rest = body.slice(i + 1);
        if (/^\s*[A-Za-z_$][\w$]*/.test(rest)) {
          hits.push({ index: m.index + 2 + i, snippet: ('{{' + body + '}}').replace(/\s+/g, ' ').trim().slice(0, 80) });
        }
        break;
      }
    }
  }
  return hits;
}

/** 遍历模板里的开始标签，引号内的 > 不算标签结束。 */
function findTags(template) {
  const tags = [];
  const n = template.length;
  let i = 0;
  while (i < n) {
    const lt = template.indexOf('<', i);
    if (lt < 0) break;
    const nameM = /^<([A-Za-z][\w:.-]*)/.exec(template.slice(lt, lt + 80));
    if (!nameM) { i = lt + 1; continue; }
    let j = lt + nameM[0].length;
    let quote = null;
    while (j < n) {
      const c = template[j];
      if (quote) { if (c === quote) quote = null; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
      j++;
    }
    tags.push({ tag: nameM[1], attrs: template.slice(lt + nameM[0].length, j), index: lt, attrOffset: lt + nameM[0].length });
    i = j + 1;
  }
  return tags;
}

// MIG006：旧插槽写法 slot="xxx"（<slot> 自身不算；v-slot / # 不算）
function findLegacySlot(template) {
  const hits = [];
  for (const t of findTags(template)) {
    if (t.tag.toLowerCase() === 'slot') continue;
    const m = /(?:^|\s)(?:slot|v-bind:slot|:slot)\s*=/.exec(t.attrs);
    if (m) {
      const lead = m[0].length - m[0].replace(/^\s+/, '').length;
      hits.push({ index: t.attrOffset + m.index + lead, snippet: ('<' + t.tag + t.attrs + '>').replace(/\s+/g, ' ').trim().slice(0, 80) });
    }
  }
  return hits;
}

// MIG007：.native 修饰符  @click.native / v-on:click.native
function findNativeModifier(template) {
  const hits = [];
  for (const t of findTags(template)) {
    const re = /(?:^|\s)(?:@|v-on:)[\w:-]+(?:\.[\w-]+)*\.native\b/g;
    let m;
    while ((m = re.exec(t.attrs))) {
      const lead = m[0].length - m[0].replace(/^\s+/, '').length;
      hits.push({ index: t.attrOffset + m.index + lead, snippet: m[0].trim() });
    }
  }
  return hits;
}

// MIG010：同一元素同时 v-if 与 v-for
function findVIfWithVFor(template) {
  const hits = [];
  for (const t of findTags(template)) {
    const hasFor = /(?:^|\s)v-for\s*=/.test(t.attrs);
    const hasIf = /(?:^|\s)v-if\s*=/.test(t.attrs);
    if (hasFor && hasIf) hits.push({ index: t.index, snippet: ('<' + t.tag + t.attrs + '>').replace(/\s+/g, ' ').trim().slice(0, 80) });
  }
  return hits;
}

// MIG008：beforeDestroy / destroyed 选项
function findDestroyedLifecycle(text) {
  return collect(text, /(?<![\w$.'"])(beforeDestroy|destroyed)\s*(?:\(\s*\)\s*\{|:\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>))/g);
}

// MIG009：this.$mp
function findDollarMp(text) {
  return collect(text, /(?<![\w$])(?:this|vm)\s*\??\.\s*\$mp\b(?![\w$])/g);
}

// MIG011：VUE_APP_ 环境变量
function findVueAppEnv(text) {
  return collect(text, /(?<![\w$])process\.env\.VUE_APP_[A-Z0-9_]+|(?<![\w$])import\.meta\.env\.VUE_APP_[A-Z0-9_]+/g);
}

// MIG012：Vuex 3 写法 new Vuex.Store( / Vue.use(Vuex)
function findVuexVue2(text) {
  const hits = [];
  hits.push(...collect(text, /(?<![\w$.])new\s+Vuex\s*\.\s*Store\s*\(/g));
  hits.push(...collect(text, /(?<![\w$.])Vue\s*\.\s*use\s*\(\s*Vuex\s*[,)]/g));
  return hits.sort((a, b) => a.index - b.index);
}

// MIG013：Sass 深度选择器 /deep/（::v-deep、:deep(、>>> 不算；没有结尾斜杠的 /deep 不算）
// 输入的 text 已去掉样式注释；字符串和 url(...) 里的 /deep/ 不算。
function findDeepSelector(text) {
  const masked = text
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (s) => s.replace(/[^\n]/g, ' '))
    .replace(/(?<![\w-])url\([^)\n]*\)/gi, (s) => s.replace(/[^\n]/g, ' '));
  return collect(masked, /\/deep\//g);
}

// MIG014：<recycle-list>（含 RecycleList / recycleList 写法）。只认模板开始标签，标签名必须完整匹配；
// <recycle-list-item>、<my-recycle-list>、属性值或文本里的 recycle-list 不算。输入的 template 已去掉 HTML 注释。
function findRecycleList(template) {
  const hits = [];
  for (const t of findTags(template)) {
    const name = t.tag.toLowerCase();
    if (name === 'recycle-list' || name === 'recyclelist') {
      hits.push({ index: t.index, snippet: ('<' + t.tag + t.attrs + '>').replace(/\s+/g, ' ').trim().slice(0, 80) });
    }
  }
  return hits;
}

module.exports = {
  findVue2Entry,
  findVuePrototype,
  findCommonJs,
  findFiltersOption,
  findTemplateFilters,
  findLegacySlot,
  findNativeModifier,
  findVIfWithVFor,
  findDestroyedLifecycle,
  findDollarMp,
  findVueAppEnv,
  findVuexVue2,
  findDeepSelector,
  findRecycleList,
  findTags,
};
