<template>
  <view>
    <text>{{ price | currency }}</text>
    <text>{{ a || b }}</text>
    <card>
      <view slot="header">标题</view>
    </card>
    <card @click.native="onTap"></card>
    <view v-for="item in list" v-if="item.show" :key="item.id">{{ item.name }}</view>
    <!-- <view slot="commented"></view> -->
    <!-- #ifdef VUE2 -->
    <text>{{ legacy | oldFilter }}</text>
    <!-- #endif -->
    <slot name="footer"></slot>
  </view>
</template>
<script>
export default {
  filters: {
    currency(v) { return '¥' + v }
  },
  beforeDestroy() {
    this.cleanup()
  },
  destroyed: function () {},
  methods: {
    onTap() {
      const q = this.$mp.query
    }
  }
}
<\/script>
<style lang="scss" scoped>
.page /deep/ .child {
  color: red;
}
/* 旧写法：.page /deep/ .old {} */
/* #ifdef VUE2 */
.legacy /deep/ .x {}
/* #endif */
.page ::v-deep .ok {}
</style>
