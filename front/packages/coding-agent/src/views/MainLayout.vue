<script setup lang="ts">
import ChatPanel from '../components/ChatPanel.vue'
</script>

<template>
  <div class="main-layout">
    <ChatPanel />
  </div>
</template>

<style scoped>
.main-layout {
  height: 100vh;
  width: 100%;
  background-color: #0E1117;
  color: #c9d1d9;
  font-family: system-ui, -apple-system, sans-serif;
  overflow: hidden;
}
</style>
