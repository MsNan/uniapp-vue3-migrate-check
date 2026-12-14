# uniapp-vue3-migrate-check

[![test](https://github.com/MsNan/uniapp-vue3-migrate-check/actions/workflows/test.yml/badge.svg)](https://github.com/MsNan/uniapp-vue3-migrate-check/actions/workflows/test.yml)
[![npx](https://img.shields.io/badge/npx-github%3AMsNan%2Funiapp--vue3--migrate--check-green)](https://github.com/MsNan/uniapp-vue3-migrate-check)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

**Offline migration checker for uni-app projects moving from Vue 2 to Vue 3.** One command lists Vue 2 patterns that the official uni-app migration guide says must be adapted: the `new Vue()` entry, `Vue.prototype`, CommonJS `require` / `module.exports`, template filters and the `filters` option, the legacy `slot="xxx"` attribute, the `.native` modifier, `beforeDestroy` / `destroyed`, `this.$mp`, `v-if` and `v-for` on the same element, a missing root `index.html`, `VUE_APP_` env variables, Vuex 3 `new Vuex.Store` / `Vue.use(Vuex)`, the Sass deep selector `/deep/`, the nvue `recycle-list` component, and nvue pages that use Vuex map helpers while `createApp` in `main.js` does not return `Vuex`. Each finding includes the replacement.

- Offline, zero dependencies, deterministic rules. No network, no uploads, no AI, no automatic rewrites.
- Every rule cites the official [uni-app Vue 2 to Vue 3 migration guide](https://uniapp.dcloud.net.cn/tutorial/migration-to-vue3.html) (`--rules`).
- Detects whether the project is Vue 2 or Vue 3 (`vueVersion` in `manifest.json`, then the `vue` dependency, then `@dcloudio/vite-plugin-uni`). In a Vue 3 project, leftover Vue 2 patterns are **errors**. In a Vue 2 project they are **migration to-do warnings**.
- Understands conditional compilation: code inside `#ifdef VUE2` / `#ifndef VUE3` is not compiled into Vue 3 and is skipped.
- Chinese text report or `--json`. Exit code 1 on errors, so it can run in CI.
- Ships `skills/uniapp-vue3-migrate-check/SKILL.md` for Claude Code / Cursor.

> 中文说明：[README.md](./README.md)

**Disclaimer:** Not affiliated with DCloud or Vue. A clean report only means these static patterns were not found. It does not prove the upgraded project will compile or run (third-party libraries and `uni_modules` plugins are skipped by default).

Related tools: [uniapp-sec-check](https://github.com/MsNan/uniapp-sec-check) (security / privacy / `pages.json` structure), [uniapp-compat-check](https://github.com/MsNan/uniapp-compat-check) (differences between H5, App and mini programs), [uniapp-route-check](https://github.com/MsNan/uniapp-route-check) (page navigation). This repo is about differences between Vue 2 and Vue 3.

## Quick start

```bash
npx -y github:MsNan/uniapp-vue3-migrate-check
npx -y github:MsNan/uniapp-vue3-migrate-check ./my-app --json
npx -y github:MsNan/uniapp-vue3-migrate-check --rules
```

| Option | Meaning |
| --- | --- |
| `--json` | JSON output: `{ root, uniApp, vueVersion, vueVersionReason, filesScanned, summary, findings[] }` |
| `--strict` | Exit 1 on warnings too (useful to clear the to-do list of a Vue 2 project) |
| `--disable ID,ID` | Turn off rules |
| `--include-uni-modules` | Also scan `uni_modules` |
| `--rules` | List rules, fixes and source links |

Exit codes: `0` clean; `1` errors (`--strict`: warnings too); `2` bad arguments or directory.

Ignore one line by putting the comment `migrate-check-ignore` on that line or the line above.

## Rules

| ID | Flags | Fix |
| --- | --- | --- |
| MIG001 | `new Vue(`, `Vue.config.productionTip`, `App.mpType = 'app'` | `export function createApp() { const app = createSSRApp(App); return { app } }` |
| MIG002 | `Vue.prototype` | `app.config.globalProperties` |
| MIG003 | No `index.html` at the project root (only if the directory looks like a uni-app project) | Add the official template |
| MIG004 | `require('...')`, `module.exports`, `exports.x =` | ES modules. Build config files such as `vite.config.js` are not checked |
| MIG005 | Template filters, `filters` option | Method calls or computed properties |
| MIG006 | `slot="xxx"` on an element | `<template v-slot:xxx>` / `<template #xxx>` |
| MIG007 | `.native` modifier | Remove it; declare events with `emits`; use `@tap` for native taps on mini programs |
| MIG008 | `beforeDestroy` / `destroyed` | `beforeUnmount` / `unmounted` |
| MIG009 | `this.$mp` | `this.$scope` |
| MIG010 | `v-if` and `v-for` on the same element | Move `v-if` to an outer `<template>`, or filter the list first |
| MIG011 | `VUE_APP_*` in a Vue 3 project | `VITE_*` and `import.meta.env` |
| MIG012 | `new Vuex.Store(`, `Vue.use(Vuex)` | `import { createStore } from 'vuex'` + `createStore({ ... })`, then `app.use(store)` in `main.js` |
| MIG013 | `/deep/` in styles: `<style>` blocks of `.vue` / `.nvue` files, and standalone `.scss` / `.sass` / `.css` / `.less` / `.styl(us)` files | Replace with `::v-deep` (or `:deep(...)`). With dart-sass this fails with `SassError: expected selector`. `::v-deep`, `:deep(`, `>>>`, and `/deep/` inside comments, strings or `url(...)` are not flagged |
| MIG014 | `<recycle-list>` start tags in templates (also `RecycleList` / `recycleList`) | The official guide gives no replacement; evaluate another list approach before migrating and test on the target version. The guide says vue3 nvue does not support `recycle-list` yet. Comments, `#ifdef VUE2` / `#ifndef VUE3` blocks, strings in `<script>`, and other names such as `<recycle-list-item>` are not flagged |
| MIG015 | A `.nvue` script calls `mapState` / `mapGetters` / `mapMutations` / `mapActions` imported from `vuex` (including aliases and `Vuex.mapState`), but the object returned by `createApp` in `main.js` (or `src/main.js`) has no `Vuex`; also flagged when `main.js` has no `createApp` (still a Vue 2 entry) | `import Vuex from 'vuex'` in `main.js` and return `{ app, Vuex }` from `createApp`. Reported on `main.js`. Not checked when no .nvue uses a map helper; same-named functions not imported from `vuex` and `.vue` files are not flagged; a return that is not an object literal, or an object with a `...` spread, cannot be judged statically and is not flagged; `migrate-check-ignore` anywhere in `main.js` silences it |

Not checked on purpose: the `v-model` change for custom components (`props.value` to `modelValue`, `$emit('input')` to `update:modelValue`), HTML tag selectors such as `div` / `p` in mini-program styles, the Promise-style API result difference (needs to know how the `.then` callback uses the value), the runtime order of `created` and `onLoad`, generic `Vue.use(` (other plugins), `slot-scope`, `.sync`, the other dart-sass issues listed in the migration guide (`/` division deprecation warning, `calc` needing units), a node-sass dependency, and automatic code rewriting.

## Development

```bash
npm test
```

Node 18 or newer.
