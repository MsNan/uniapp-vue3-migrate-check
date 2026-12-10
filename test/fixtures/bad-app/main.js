import Vue from 'vue'
import App from './App'
import store from './store'
Vue.config.productionTip = false
App.mpType = 'app'
Vue.prototype.$store = store
const utils = require('./utils.js')
const app = new Vue({
  ...App
})
app.$mount()
