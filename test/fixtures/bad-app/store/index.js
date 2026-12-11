import Vue from 'vue'
import Vuex from 'vuex'
Vue.use(Vuex)
const store = new Vuex.Store({
  state: {},
})
// #ifdef VUE2
const legacy = new Vuex.Store({ state: { legacy: true } })
// #endif
export default store
