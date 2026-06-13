<script setup lang="ts">
import { Coin, VideoPlay, Delete } from '@element-plus/icons-vue'
import type { Application } from '../api/codingAgent'

defineProps<{
  app: Application
}>()

const emit = defineEmits<{
  (e: 'enter', app: Application): void
  (e: 'delete', app: Application): void
}>()

// 格式化 Token 数量
const formatToken = (num: number) => {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
  return num.toString()
}
</script>

<template>
  <div class="app-card">
    <div class="app-card__header">
      <h3 class="app-card__name">{{ app.name }}</h3>
    </div>
    <p class="app-card__remark">{{ app.remark || '暂无备注' }}</p>
    <div class="app-card__token">
      <el-icon><Coin /></el-icon>
      <span>Token: {{ formatToken(app.tokenUsage) }}</span>
    </div>
    <div class="app-card__actions">
      <el-button type="primary" size="small" @click.stop="emit('enter', app)">
        <el-icon><VideoPlay /></el-icon>
        进入
      </el-button>
      <el-button type="danger" size="small" plain @click.stop="emit('delete', app)">
        <el-icon><Delete /></el-icon>
        删除
      </el-button>
    </div>
  </div>
</template>

<style scoped>
.app-card {
  padding: 20px;
  background-color: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
  transition: border-color 0.2s;
}

.app-card:hover {
  border-color: #484f58;
}

.app-card__header {
  margin-bottom: 8px;
}

.app-card__name {
  font-size: 15px;
  font-weight: 600;
  color: #e6edf3;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-card__remark {
  font-size: 13px;
  color: #8b949e;
  margin: 0 0 12px 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-card__token {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #8b949e;
  margin-bottom: 16px;
}

.app-card__actions {
  display: flex;
  gap: 8px;
}
</style>
