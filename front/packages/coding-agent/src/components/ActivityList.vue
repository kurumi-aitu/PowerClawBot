<script setup lang="ts">
import type { Application } from '../api/codingAgent'

const props = defineProps<{
  activities: Application[]
}>()

// 格式化相对时间
const formatRelativeTime = (dateStr: string) => {
  const date = new Date(dateStr)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (hours < 24) return `${hours} 小时前`
  if (days < 7) return `${days} 天前`
  return date.toLocaleDateString('zh-CN')
}

const emit = defineEmits<{
  (e: 'click', app: Application): void
}>()
</script>

<template>
  <div class="activity-list">
    <div
      v-for="app in activities"
      :key="app.appId"
      class="activity-list__item"
      @click="emit('click', app)"
    >
      <div class="activity-list__dot" />
      <div class="activity-list__content">
        <span class="activity-list__name">{{ app.name }}</span>
        <span class="activity-list__time">{{ formatRelativeTime(app.updatedAt) }}</span>
      </div>
    </div>
    <div v-if="activities.length === 0" class="activity-list__empty">
      暂无活跃记录
    </div>
  </div>
</template>

<style scoped>
.activity-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.activity-list__item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 6px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.activity-list__item:hover {
  background-color: #161b22;
}

.activity-list__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: #3fb950;
  flex-shrink: 0;
}

.activity-list__content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex: 1;
  min-width: 0;
}

.activity-list__name {
  font-size: 14px;
  color: #c9d1d9;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.activity-list__time {
  font-size: 12px;
  color: #8b949e;
  flex-shrink: 0;
  margin-left: 12px;
}

.activity-list__empty {
  padding: 24px;
  text-align: center;
  color: #8b949e;
  font-size: 14px;
}
</style>
