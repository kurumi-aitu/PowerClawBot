<script setup lang="ts">
import type { Project } from '../api/codingAgent'

defineProps<{
  project: Project
  appCount?: number
}>()

const emit = defineEmits<{
  (e: 'click', project: Project): void
}>()

// 格式化日期
const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  })
}
</script>

<template>
  <div class="project-card" @click="emit('click', project)">
    <div class="project-card__header">
      <h3 class="project-card__name">{{ project.name }}</h3>
    </div>
    <p class="project-card__desc">{{ project.description || '暂无描述' }}</p>
    <div class="project-card__footer">
      <span class="project-card__count">{{ appCount ?? 0 }} 个应用</span>
      <span class="project-card__date">创建于 {{ formatDate(project.createdAt) }}</span>
    </div>
  </div>
</template>

<style scoped>
.project-card {
  padding: 20px;
  background-color: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
  cursor: pointer;
  transition: border-color 0.2s, transform 0.2s;
}

.project-card:hover {
  border-color: #58a6ff;
  transform: translateY(-2px);
}

.project-card__header {
  margin-bottom: 8px;
}

.project-card__name {
  font-size: 16px;
  font-weight: 600;
  color: #e6edf3;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.project-card__desc {
  font-size: 13px;
  color: #8b949e;
  margin: 0 0 16px 0;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 36px;
}

.project-card__footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: #8b949e;
}
</style>
