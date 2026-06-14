<script setup lang="ts">
import { type Component } from 'vue'
import { DataLine } from '@element-plus/icons-vue'

defineProps<{
  title: string
  value: string | number
  icon?: Component
}>()
</script>

<template>
  <div class="stats-card">
    <div class="stats-card__icon">
      <el-icon :size="28">
        <component :is="icon || DataLine" />
      </el-icon>
    </div>
    <div class="stats-card__content">
      <div class="stats-card__value">{{ value }}</div>
      <div class="stats-card__title">{{ title }}</div>
    </div>
  </div>
</template>

<style scoped>
.stats-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px 24px;
  background-color: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
  min-width: 180px;
}

.stats-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background-color: rgba(88, 166, 255, 0.1);
  color: #58a6ff;
}

.stats-card__value {
  font-size: 24px;
  font-weight: 700;
  color: #e6edf3;
  line-height: 1.2;
}

.stats-card__title {
  font-size: 13px;
  color: #8b949e;
  margin-top: 2px;
}
</style>
