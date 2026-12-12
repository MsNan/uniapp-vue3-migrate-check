<template>
  <view>
    <text>{{ currency(price) }}</text>
    <text>{{ a || b }}</text>
    <card>
      <template #header><view>标题</view></template>
    </card>
    <card @click="onTap"></card>
    <template v-for="item in list" :key="item.id">
      <view v-if="item.show">{{ item.name }}</view>
    </template>
  </view>
</template>
<script>
import { formatPrice } from '../../utils.js'
export default {
  beforeUnmount() {},
  unmounted() {},
  methods: {
    currency(v) { return formatPrice(v) },
    onTap() {
      const q = this.$scope
    }
  }
}
<\/script>
<style lang="scss" scoped>
.page ::v-deep .child {}
.page :deep(.child) {}
</style>
