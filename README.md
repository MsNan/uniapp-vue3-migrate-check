# uniapp-vue3-migrate-check

[![test](https://github.com/MsNan/uniapp-vue3-migrate-check/actions/workflows/test.yml/badge.svg)](https://github.com/MsNan/uniapp-vue3-migrate-check/actions/workflows/test.yml)
[![npx](https://img.shields.io/badge/npx-github%3AMsNan%2Funiapp--vue3--migrate--check-green)](https://github.com/MsNan/uniapp-vue3-migrate-check)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

**uni-app Vue 2 → Vue 3 迁移自查**：一条命令列出项目里官方迁移文档写明「迁移到 Vue 3 必须适配」的 Vue 2 写法，例如 `new Vue()` 入口、`Vue.prototype`、CommonJS `require`、模板过滤器、旧插槽 `slot="xxx"`、`.native` 修饰符、`beforeDestroy` / `destroyed`、`this.$mp`、同一元素上的 `v-if` + `v-for`、根目录缺少 `index.html`、`VUE_APP_` 环境变量、Vuex 3 的 `new Vuex.Store` / `Vue.use(Vuex)`、Sass 深度选择器 `/deep/`、nvue 的 `recycle-list` 组件、nvue 用了 Vuex 的 map 辅助方法但 `main.js` 的 `createApp` 返回值里没有 `Vuex`，并给出对应改法。

- 离线、零依赖、只用确定性规则，不联网、不上传代码、不调用 AI、不自动改代码
- 每条规则都对应 [uni-app 官方 Vue2 迁移 Vue3 文档](https://uniapp.dcloud.net.cn/tutorial/migration-to-vue3.html)（部分附 Vue 3 迁移指南链接，`--rules` 查看）
- 自动判断项目是 Vue 2 还是 Vue 3（`manifest.json` 的 `vueVersion` → `package.json` 的 `vue` 依赖 → `@dcloudio/vite-plugin-uni`）：Vue 3 项目里的 Vue 2 写法记为**错误**；Vue 2 项目里的同样写法记为**迁移待办警告**
- 认识条件编译：`#ifdef VUE2` / `#ifndef VUE3` 里的写法不会编进 Vue 3，跳过
- 人看的中文报告 + `--json`，有错误时退出码 1，可直接放进 CI
- 附带 `skills/uniapp-vue3-migrate-check/SKILL.md`，Claude Code / Cursor 等 agent 能按它运行并逐条修复

> English: [README.en.md](./README.en.md)

**免责声明**：与 DCloud / Vue 无关。本工具只检查能在源码里静态看到的写法，检查通过不等于升级后一定能编译或运行成功（第三方组件库、`uni_modules` 插件默认不扫）。

和同系列工具的分工：

- [uniapp-sec-check](https://github.com/MsNan/uniapp-sec-check)：上线前安全 / 隐私 / `pages.json` 结构
- [uniapp-compat-check](https://github.com/MsNan/uniapp-compat-check)：跨端兼容（H5 / App / 小程序之间的差异）
- [uniapp-route-check](https://github.com/MsNan/uniapp-route-check)：页面跳转写法
- 本仓库：Vue 2 和 Vue 3 之间的差异（版本迁移，不是端差异）

---

## 快速开始

```bash
# 在 uni-app 项目根目录（有 manifest.json 或 src/manifest.json）
npx -y github:MsNan/uniapp-vue3-migrate-check

# 指定目录 / 输出 JSON
npx -y github:MsNan/uniapp-vue3-migrate-check ./my-app --json

# 查看全部规则、改法和官方依据
npx -y github:MsNan/uniapp-vue3-migrate-check --rules
```

输出示例（节选，来自 `test/fixtures/bad-app`，一个 Vue 3 项目）：

```text
✖ 错误 MIG001 Vue 2 入口写法（new Vue / Vue.config.productionTip / App.mpType）
   main.js:8
   这是 Vue 2 的入口写法。改为 export function createApp() { const app = createSSRApp(App); return { app } }，删掉 Vue.config.productionTip 和 App.mpType。
✖ 错误 MIG005 过滤器（模板 {{ x | f }} 或 filters 选项）
   pages/index/index.vue:3
   模板插值里用了过滤器。Vue 3 删除了过滤器，改为方法调用或计算属性。
✖ 错误 MIG006 旧插槽写法 slot=xxx
   pages/index/index.vue:6
   元素上用了 slot="..." 指定插槽。官方：Vue 3 将不支持 slot="xxx" 的用法，请使用 v-slot:xxx。
```

| 选项 | 说明 |
| --- | --- |
| `--json` | 输出 JSON：`{ root, uniApp, vueVersion, vueVersionReason, filesScanned, summary, findings[] }` |
| `--strict` | 有警告也返回 1（Vue 2 项目想把迁移待办清零时用） |
| `--disable ID,ID` | 关闭指定规则 |
| `--include-uni-modules` | 也扫描 `uni_modules`（默认跳过插件） |
| `--rules` | 列出规则、改法和依据链接 |

退出码：`0` 通过；`1` 有错误（`--strict` 时含警告）；`2` 参数或目录错误。

单行忽略：在该行或上一行写注释 `migrate-check-ignore`。

---

## 检查什么

| ID | 检查 | 改法 | 依据（uni-app 官方迁移文档） |
| --- | --- | --- | --- |
| MIG001 | `new Vue(`、`Vue.config.productionTip`、`App.mpType = 'app'` | `export function createApp() { const app = createSSRApp(App); return { app } }` | 「main.js」：Vue 3 不再需要 `Vue.config.productionTip` 和 `App.mpType` |
| MIG002 | `Vue.prototype` | `app.config.globalProperties` | 「全局属性」 |
| MIG003 | 项目根目录没有 `index.html`（仅当目录像 uni-app 项目，即有 manifest.json / pages.json） | 按官方模板新建 | 「项目根目录必需创建 index.html 文件」 |
| MIG004 | `require('...')`、`module.exports`、`exports.x =` | `import` / `export default` | 「只支持使用 ES6 模块规范」。`*.config.js` 等构建配置不检查 |
| MIG005 | 模板插值里的过滤器、`filters` 选项 | 方法调用或计算属性 | 「不再支持过滤器」。逻辑或和字符串里的竖线不算 |
| MIG006 | 元素上的 `slot="xxx"`（`<slot>` 自身、`v-slot`、`#` 不算） | `<template v-slot:xxx>` / `<template #xxx>` | 「插槽的适配」：Vue3 将不支持 `slot="xxx"` 的用法 |
| MIG007 | `@click.native` / `v-on:click.native` | 去掉 `.native`；子组件 `emits` 声明；小程序端原生点击可用 `@tap` | 「事件的适配」：去除了 `.native` 修饰符 |
| MIG008 | `beforeDestroy` / `destroyed` 选项 | `beforeUnmount` / `unmounted` | 「生命周期的适配」 |
| MIG009 | `this.$mp` | `this.$scope` | 「`$mp` 调整为 `$scope`」 |
| MIG010 | 同一元素同时有 `v-if` 和 `v-for` | `v-if` 移到外层 `<template>`，或先过滤列表 | 「避免在同一元素上同时使用 v-if 与 v-for」：Vue3 中 v-if 总是优先于 v-for |
| MIG011 | Vue 3 项目里的 `.env` 变量 `VUE_APP_*`，或代码里的 `process.env.VUE_APP_*` | `VITE_*` + `import.meta.env` | 「环境变量」：Vue 3 根目录 .env 文件必须 `VITE_` 开头。只在项目判定为 Vue 3 时检查 |
| MIG012 | `new Vuex.Store(`、`Vue.use(Vuex)` | `import { createStore } from 'vuex'` + `createStore({ ... })`，`main.js` 里 `app.use(store)` | 「vuex 用法」：Vue 3 用 `createStore` 创建 store。`createStore`、`app.use(store)`、其他插件的 `Vue.use(xxx)` 不报 |
| MIG013 | 样式里的 `/deep/`：`.vue` / `.nvue` 的 `<style>` 区块（任意 lang），以及独立的 `.scss` / `.sass` / `.css` / `.less` / `.styl(us)` 文件 | 改为 `::v-deep`（或 `:deep(...)`） | 「sass预处理器」→「node-sass升级dart-sass常见问题及改进方法」：`SassError: expected selector. /deep/`，解决方案 `/deep/` 替换成 `::v-deep`。`::v-deep`、`:deep(`、`>>>` 不报；注释、字符串、`url(...)` 里的 `/deep/` 不报 |
| MIG014 | 模板里的 `<recycle-list>` 开始标签（含 `RecycleList` / `recycleList`） | 官方没有给出替代写法；迁移前另行评估替代的列表方案，并在目标版本上实测 | 「vue3 nvue 暂不支持 recycle-list 组件」。[recycle-list 组件文档](https://uniapp.dcloud.net.cn/component/recycle-list.html)：app 端 nvue 专用组件。注释、`#ifdef VUE2` / `#ifndef VUE3` 区块、script 里的字符串、`<recycle-list-item>` 这类其他名字不报 |
| MIG015 | `.nvue` 的 script 里调用了从 `vuex` 导入的 `mapState` / `mapGetters` / `mapMutations` / `mapActions`（含别名、`Vuex.mapState` 这类写法），而 `main.js`（或 `src/main.js`）的 `createApp` 返回对象里没有 `Vuex`；`main.js` 里没有 `createApp`（还是 Vue 2 入口）也报 | `main.js` 里 `import Vuex from 'vuex'`，`createApp` 返回 `{ app, Vuex }` | 「在 nvue 使用 Vuex」：在 Vue3 中，如果 nvue 使用了 Vuex 的相关 API，需要在 main.js 的 createApp 的返回值中 return 一下 Vuex（示例注释：如果 nvue 使用 vuex 的各种map工具方法时，必须 return Vuex）。报在 `main.js`。没有 .nvue 用 map 方法时不检查；没从 `vuex` 导入的同名函数、`.vue` 文件不报；返回值不是对象字面量或对象里有 `...` 展开时无法静态判断，不报；`main.js` 里任意位置写 `migrate-check-ignore` 可忽略 |

级别：项目判定为 Vue 3 时以上都是错误；判定为 Vue 2 或无法判定时都是警告。

**刻意不做**：
- Promise 化 API 返回值的差异（Vue 2 的 `then` 收到 `[err, res]`，Vue 3 失败进 `catch`）：要判断 `.then` 回调怎么用返回值，静态误报风险高
- `created` 与 `onLoad` 的先后顺序：运行时行为，静态看不出来
- 其他插件的 `Vue.use(`：uni-app 的 Vue 3 入口是否仍可用没有在官方迁移文档里明确写出，先不报（只报 `Vue.use(Vuex)`，见 MIG012）
- `slot-scope`、`.sync`：uni-app 官方迁移文档没有单列，先不报
- `v-model` 适配（自定义组件 `props.value` → `modelValue`、`$emit('input')` → `update:modelValue`）：prop 名叫 `value` 很常见，静态判断它是不是 `v-model` 的值误报风险高，先不报
- 小程序平台 style 里的 `div`、`p` 等 HTML 标签选择器：官方限定在小程序平台，普通 Vue 网页后台合法使用这类选择器，先不报
- dart-sass 的另外两个问题：「WARNING: Using / for division is deprecated」和 `calc` 特定情况需要带单位（`SassError: xxx and xxx are incompatible`），先不检查；也不检查依赖里是否装了 node-sass
- nvue 里用 `this.$store` 等 map 辅助方法以外的 Vuex API：官方正文写「Vuex 的相关 API」，示例注释限定为「各种map工具方法」，先只按 map 辅助方法检查
- 自动改写代码

---

## 在 AI 编辑器里用

把 [`skills/uniapp-vue3-migrate-check/SKILL.md`](./skills/uniapp-vue3-migrate-check/SKILL.md) 拷到项目的技能目录，或让 agent 直接 `npx -y github:MsNan/uniapp-vue3-migrate-check . --json`。

---

## 开发

```bash
npm test
node bin/cli.js test/fixtures/clean-app
node bin/cli.js test/fixtures/bad-app
node bin/cli.js test/fixtures/vue2-app
```

需要 Node 18 或以上。欢迎在 Issues 里反馈误报（请附最小复现和官方文档出处）。
