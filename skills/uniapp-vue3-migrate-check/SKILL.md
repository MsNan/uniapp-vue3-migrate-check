---
name: uniapp-vue3-migrate-check
description: uni-app Vue 2 → Vue 3 迁移自查。用户要把 uni-app 项目从 Vue 2 升到 Vue 3，或 Vue 3 项目里出现过滤器失效、slot="xxx" 不生效、.native 无效、beforeDestroy 不执行、new Vue 报错、require is not defined、缺少 index.html 时使用：运行离线确定性检查器，列出官方迁移文档写明要改的 Vue 2 写法并逐条给出改法。
---
# uni-app Vue 2 → Vue 3 迁移自查

## 什么时候用
- 用户准备把 uni-app 项目从 Vue 2 升级到 Vue 3，想先知道哪些写法必须改
- Vue 3 项目编译或运行时出现：过滤器不生效、`slot="xxx"` 内容不显示、`.native` 事件不触发、`destroyed` 不执行、`new Vue is not a constructor`、`require is not defined`、找不到 `index.html`、样式编译报 `SassError: expected selector`（`/deep/`）、nvue 页面里的 `recycle-list` 列表不显示
- 接手一个老项目，想判断它是 Vue 2 还是 Vue 3、离 Vue 3 还差哪些改动

## 步骤
1. 在项目根目录（有 `manifest.json` 或 `src/manifest.json`）运行：
   ```bash
   npx -y github:MsNan/uniapp-vue3-migrate-check . --json
   ```
   不要加 `--include-uni-modules`，除非用户要求检查插件。
2. 看 `vueVersion`：`3` 时发现项是错误（说明 Vue 3 项目里残留了 Vue 2 写法）；`2` 或 `null` 时是警告（迁移待办清单）。
3. 解析 `findings[]`：每项有 `id`、`severity`、`file`、`line`、`message`。
4. 按下面的改法逐条修改后重新运行。Vue 2 项目想把待办清零时加 `--strict` 看退出码。

## 修复原则
- **MIG001**：`main.js` 里的 `new Vue({...App})`、`app.$mount()`、`Vue.config.productionTip`、`App.mpType = 'app'` 改为 `import { createSSRApp } from 'vue'` + `export function createApp() { const app = createSSRApp(App); return { app } }`。
- **MIG002**：`Vue.prototype.$x = ...` 改为 `app.config.globalProperties.$x = ...`；插件用 `app.use(...)`。
- **MIG003**：在项目根目录新建 `index.html`，内容用官方迁移文档里的模板（`<div id="app"><!--app-html--></div>` 和 `<script type="module" src="/main.js">`）。
- **MIG004**：`require('x')` 改为 `import x from 'x'`，`module.exports` 改为 `export default`。构建配置文件（`vite.config.js` 等）不检查。
- **MIG005**：模板 `{{ x | f }}` 改为 `{{ f(x) }}`（把过滤器写成 methods 或计算属性）；删掉 `filters` 选项。
- **MIG006**：`<view slot="header">` 改为 `<template v-slot:header><view></view></template>` 或 `<template #header>`。
- **MIG007**：去掉 `.native`。子组件用 `emits` 声明事件；Vue 3 小程序端监听原生点击可改用 `@tap`。
- **MIG008**：`beforeDestroy` → `beforeUnmount`，`destroyed` → `unmounted`。
- **MIG009**：`this.$mp` → `this.$scope`。
- **MIG010**：同一元素同时有 `v-if` 和 `v-for` 时，把 `v-if` 放到外层 `<template v-for>`，或先用计算属性过滤列表。Vue 3 中 `v-if` 优先于 `v-for`。
- **MIG011**：Vue 3 项目 `.env` 里 `VUE_APP_X` 改为 `VITE_X`，代码里 `process.env.VUE_APP_X` 改为 `import.meta.env.VITE_X`。
- **MIG012**：`new Vuex.Store({...})` 改为 `import { createStore } from 'vuex'` + `createStore({...})`；删掉 `Vue.use(Vuex)`，在 `main.js` 的 `createApp` 里 `app.use(store)`。nvue 用到 Vuex 的 map 辅助方法时，`createApp` 返回值里还要 `return Vuex`。
- **MIG013**：样式里的 `/deep/`（`.vue` / `.nvue` 的 `<style>`，以及 `.scss` / `.sass` / `.css` / `.less` / `.styl(us)` 文件）改为 `::v-deep`，例如 `.a /deep/ .b {}` → `.a ::v-deep .b {}`；或改成 `:deep(.b)`，例如 `.a :deep(.b) {}`。`::v-deep`、`:deep(`、`>>>` 不用改。
- **MIG014**：nvue 模板里的 `<recycle-list>`（官方：vue3 nvue 暂不支持 recycle-list 组件）。官方没有给出替代写法，不要擅自批量替换；告知用户需要另行评估替代的列表方案，并在目标版本上实测。
- **MIG015**：某个 `.nvue` 用了从 `vuex` 导入的 `mapState` / `mapGetters` / `mapMutations` / `mapActions`，但 `main.js` 的 `createApp` 返回值里没有 `Vuex`（报告在 `main.js`）。在 `main.js` 里 `import Vuex from 'vuex'`，把 `return { app }` 改成 `return { app, Vuex }`。如果 `main.js` 还是 Vue 2 入口，迁移成 `createApp` 时一并加上。

## 不要做
- 不要自动改写整份 `main.js` 或批量替换生命周期名而不看上下文；逐条确认后再改。
- 不要为了让检查通过而用 `--disable` 关掉规则，除非用户明确同意。
- 不要声称「检查通过 = 升级后一定能编译或运行成功」。本工具只查官方迁移文档里能静态看到的写法，第三方组件库、uni_modules 插件默认不扫。
- `#ifdef VUE2` / `#ifndef VUE3` 里的写法不会编进 Vue 3，工具会跳过；不要把它们当成必须修改的项。

规则依据：运行 `npx -y github:MsNan/uniapp-vue3-migrate-check --rules` 查看每条规则的改法和官方文档链接。
