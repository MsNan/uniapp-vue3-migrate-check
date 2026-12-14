import App from './App'
import { createSSRApp } from 'vue'
import Vuex from 'vuex'
export function createApp() {
  const app = createSSRApp(App)
  app.config.globalProperties.$http = () => {}
  return {
    app,
    Vuex, // nvue 使用 vuex 的 map 辅助方法时必须 return Vuex
  }
}
