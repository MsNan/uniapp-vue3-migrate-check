'use strict';

const SRC = {
  migrate: 'https://uniapp.dcloud.net.cn/tutorial/migration-to-vue3.html',
  vueFilters: 'https://v3-migration.vuejs.org/zh/breaking-changes/filters.html',
  vueSlots: 'https://v3-migration.vuejs.org/zh/breaking-changes/slots-unification.html',
  vueNative: 'https://v3-migration.vuejs.org/zh/breaking-changes/v-on-native-modifier-removed.html',
  vueLifecycle: 'https://v3-migration.vuejs.org/zh/breaking-changes/vnode-lifecycle-events.html',
  vuex4: 'https://vuex.vuejs.org/zh/guide/migrating-to-4-0-from-3-x.html',
  recycleList: 'https://uniapp.dcloud.net.cn/component/recycle-list.html',
  vueVIfVFor: 'https://v3-migration.vuejs.org/zh/breaking-changes/v-if-v-for.html',
};

const RULES = {
  MIG001: {
    name: 'vue2-entry',
    title: 'Vue 2 入口写法（new Vue / Vue.config.productionTip / App.mpType）',
    fix: '改为 export function createApp() { const app = createSSRApp(App); return { app } }，删掉 Vue.config.productionTip 和 App.mpType。',
    sources: [SRC.migrate],
  },
  MIG002: {
    name: 'vue-prototype',
    title: 'Vue.prototype 全局属性',
    fix: '改为 app.config.globalProperties.xxx = ...；插件用 app.use(...)。',
    sources: [SRC.migrate],
  },
  MIG003: {
    name: 'missing-index-html',
    title: '项目根目录缺少 index.html（Vue 3 必需）',
    fix: '在项目根目录新建 index.html（官方迁移文档给出了模板，里面用 <script type="module" src="/main.js">）。',
    sources: [SRC.migrate],
  },
  MIG004: {
    name: 'commonjs',
    title: 'CommonJS 写法（require / module.exports / exports.）',
    fix: '改为 ES6 模块：import x from "..." 和 export default { ... }。',
    sources: [SRC.migrate],
  },
  MIG005: {
    name: 'filters',
    title: '过滤器（模板 {{ x | f }} 或 filters 选项）',
    fix: 'Vue 3 删除了过滤器，改为方法调用或计算属性。',
    sources: [SRC.migrate, SRC.vueFilters],
  },
  MIG006: {
    name: 'legacy-slot',
    title: "旧插槽写法 slot=xxx",
    fix: '改为 <template v-slot:xxx> / <template #xxx>。',
    sources: [SRC.migrate, SRC.vueSlots],
  },
  MIG007: {
    name: 'native-modifier',
    title: '.native 事件修饰符',
    fix: 'Vue 3 移除了 .native。子组件用 emits 声明事件；小程序端监听原生点击可改用 @tap。',
    sources: [SRC.migrate, SRC.vueNative],
  },
  MIG008: {
    name: 'destroyed-lifecycle',
    title: 'beforeDestroy / destroyed 生命周期',
    fix: '改为 beforeUnmount / unmounted（组合式 API 为 onBeforeUnmount / onUnmounted）。',
    sources: [SRC.migrate],
  },
  MIG009: {
    name: 'dollar-mp',
    title: 'this.$mp',
    fix: 'Vue 3 中 this.$mp 调整为 this.$scope。',
    sources: [SRC.migrate],
  },
  MIG010: {
    name: 'v-if-with-v-for',
    title: '同一元素上同时使用 v-if 与 v-for',
    fix: 'Vue 3 中 v-if 优先于 v-for，结果和 Vue 2 不同。把 v-if 移到外层 <template>，或先用计算属性过滤列表。',
    sources: [SRC.migrate, SRC.vueVIfVFor],
  },
  MIG011: {
    name: 'vue-app-env',
    title: 'Vue 3 项目里使用 VUE_APP_ 环境变量',
    fix: '.env 里改成 VITE_ 前缀，代码里用 import.meta.env.VITE_xxx。',
    sources: [SRC.migrate],
  },
  MIG012: {
    name: 'vuex3-store',
    title: 'Vuex 3 写法（new Vuex.Store / Vue.use(Vuex)）',
    fix: '改为 import { createStore } from "vuex" + const store = createStore({ ... })，在 main.js 的 createApp 里用 app.use(store) 安装；nvue 用到 Vuex 的 map 辅助方法时，createApp 的返回值里还要 return Vuex。',
    sources: [SRC.migrate, SRC.vuex4],
  },
  MIG013: {
    name: 'sass-deep-selector',
    title: 'Sass 深度选择器 /deep/',
    fix: '改为 ::v-deep（或 :deep(...)）。检查范围：.vue / .nvue 的 <style> 区块，以及独立的 .scss / .sass / .css / .less / .styl(us) 文件；注释、字符串、url(...) 里的 /deep/ 不报，::v-deep、:deep(、>>> 不报。',
    sources: [SRC.migrate],
  },
  MIG014: {
    name: 'nvue-recycle-list',
    title: 'nvue 的 recycle-list 组件',
    fix: '官方迁移文档只写明「vue3 nvue 暂不支持 recycle-list 组件」，没有给出替代写法；迁移前需要另行评估替代的列表方案，并在目标版本上实测。只报模板里的 <recycle-list> 开始标签（含 RecycleList）；注释、#ifdef VUE2 / #ifndef VUE3 区块、script 里的字符串、recycle-list-item 这类其他名字不报。',
    sources: [SRC.migrate, SRC.recycleList],
  },
  MIG015: {
    name: 'nvue-vuex-return',
    title: 'nvue 使用 Vuex map 辅助方法，但 createApp 返回值里没有 Vuex',
    fix: '在 main.js 里 import Vuex from "vuex"，并让 createApp 返回 { app, Vuex }（官方示例：如果 nvue 使用 vuex 的各种map工具方法时，必须 return Vuex）。',
    sources: [SRC.migrate],
  },
};

module.exports = { RULES, SRC };
