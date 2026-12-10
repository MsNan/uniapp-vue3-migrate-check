<template>
  <view>
    <text>{{ price | currency }}</text>
    <child><view slot="header">x</view></child>
  </view>
</template>
<script>
export default {
  destroyed() {}
}
<\/script>
