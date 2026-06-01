<template>
  <div class="job-timeline-container">
    <!-- Header -->
    <div class="job-timeline-header">
      <h2 class="job-timeline-title">
        <el-icon><List /></el-icon>
        {{ t('jobs.title') }}
      </h2>
      <el-button :icon="Refresh" circle @click="loadTasks" :loading="loading" />
    </div>

    <!-- Content -->
    <div class="job-timeline-content">
      <div v-if="loading && tasks.length === 0" class="loading-state">
        <el-skeleton :count="5" animated />
      </div>

      <div v-else-if="tasks.length === 0" class="empty-state">
        <el-empty :description="t('jobs.noJobs')" />
      </div>

      <div v-else class="tasks-list">
        <div
          v-for="task in tasks"
          :key="task.id"
          :class="['task-card', { 'is-disabled': !task.isEnabled }]"
        >
          <div class="task-card-content">
            <!-- 类型图标 -->
            <div class="task-type-icon">
              <el-icon :class="getTypeIconClass(task.type)">
                <component :is="getTypeIcon(task.type)" />
              </el-icon>
            </div>

            <!-- 任务信息 -->
            <div class="task-info">
              <div class="task-header">
                <h3 class="task-name">{{ task.name }}</h3>
                <el-tag :type="getTypeTagType(task.type)" size="small">
                  {{ getTypeLabel(task.type) }}
                </el-tag>
                <el-tag v-if="task.once" type="warning" size="small" effect="plain">
                  {{ t('jobs.once') }}
                </el-tag>
              </div>

              <p v-if="task.describe" class="task-desc">{{ task.describe }}</p>

              <div class="task-meta">
                <!-- 智能体信息 -->
                <div v-if="task.runAgentInfo" class="meta-item">
                  <div class="agent-avatar-small">
                    {{ task.runAgentInfo.name.slice(0, 2) }}
                  </div>
                  <span>{{ task.runAgentInfo.name }}</span>
                </div>

                <!-- Cron 表达式 -->
                <div v-if="task.type === TaskType.Cron && task.cron" class="meta-item">
                  <el-icon><Calendar /></el-icon>
                  <code class="cron-expression">{{ task.cron }}</code>
                </div>

                <!-- 启用状态 -->
                <div class="meta-item">
                  <el-icon :class="task.isEnabled ? 'status-enabled' : 'status-disabled'">
                    <component :is="task.isEnabled ? CircleCheck : CircleClose" />
                  </el-icon>
                  <span>{{ task.isEnabled ? t('jobs.enabled') : t('jobs.disabled') }}</span>
                </div>
              </div>

              <!-- 内容预览 -->
              <div v-if="task.content" class="task-content-preview">
                <pre>{{ task.content }}</pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  List, Refresh, Calendar, CircleCheck, CircleClose,
  Clock, Lightning, Folder
} from '@element-plus/icons-vue';
import { tasksApi } from '../../api/index.js';
import type { ITask } from '@xyxandwxx/api-gateway';
import { TaskType } from '@xyxandwxx/api-gateway';

const { t } = useI18n();

const tasks = ref<ITask[]>([]);
const loading = ref(false);

onMounted(() => {
  loadTasks();
});

const loadTasks = async () => {
  loading.value = true;
  try {
    const res = await tasksApi.getTasks();
    if (res.success && res.data) {
      tasks.value = res.data;
    }
  } catch (error) {
    console.error('[JobTimeline] Failed to load tasks:', error);
  } finally {
    loading.value = false;
  }
};

const getTypeIcon = (type: TaskType) => {
  switch (type) {
    case TaskType.Cron:
      return Clock;
    case TaskType.Normal:
      return Lightning;
    default:
      return Folder;
  }
};

const getTypeIconClass = (type: TaskType) => {
  switch (type) {
    case TaskType.Cron:
      return 'icon-cron';
    case TaskType.Normal:
      return 'icon-normal';
    default:
      return 'icon-default';
  }
};

const getTypeTagType = (type: TaskType): 'warning' | 'success' | 'info' => {
  switch (type) {
    case TaskType.Cron:
      return 'warning';
    case TaskType.Normal:
      return 'success';
    default:
      return 'info';
  }
};

const getTypeLabel = (type: TaskType) => {
  switch (type) {
    case TaskType.Cron:
      return t('jobs.typeCron');
    case TaskType.Normal:
      return t('jobs.typeNormal');
    default:
      return type;
  }
};
</script>

<style scoped>
.job-timeline-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background-color: var(--el-bg-color-page);
}

.job-timeline-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24px 32px;
  background-color: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color);
}

.job-timeline-title {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-size: 24px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.job-timeline-content {
  flex: 1;
  overflow-y: auto;
  padding: 32px;
}

.loading-state {
  padding: 32px;
}

.empty-state {
  display: flex;
  justify-content: center;
  align-items: center;
  min-height: 400px;
}

.tasks-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.task-card {
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  padding: 20px;
  transition: all 0.3s ease;
}

.task-card:hover {
  border-color: var(--el-color-primary-light-5);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
}

.task-card.is-disabled {
  opacity: 0.6;
}

.task-card-content {
  display: flex;
  gap: 16px;
}

.task-type-icon {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: var(--el-fill-color-light);
}

.task-type-icon .el-icon {
  font-size: 20px;
}

.task-type-icon .icon-cron {
  color: var(--el-color-warning);
}

.task-type-icon .icon-normal {
  color: var(--el-color-success);
}

.task-type-icon .icon-default {
  color: var(--el-text-color-secondary);
}

.task-info {
  flex: 1;
  min-width: 0;
}

.task-header {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.task-name {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.task-desc {
  margin: 0 0 12px 0;
  font-size: 14px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.task-meta {
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.agent-avatar-small {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: linear-gradient(135deg, var(--el-color-primary-light-3), var(--el-color-primary));
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  color: white;
}

.cron-expression {
  font-family: 'Courier New', Consolas, monospace;
  font-size: 12px;
  padding: 2px 8px;
  background-color: var(--el-fill-color-light);
  border-radius: 4px;
}

.status-enabled {
  color: var(--el-color-success);
}

.status-disabled {
  color: var(--el-text-color-placeholder);
}

.task-content-preview {
  margin-top: 12px;
  padding: 12px;
  background-color: var(--el-fill-color-lighter);
  border-radius: 8px;
  overflow: hidden;
}

.task-content-preview pre {
  margin: 0;
  font-size: 12px;
  font-family: 'Courier New', Consolas, monospace;
  color: var(--el-text-color-secondary);
  white-space: pre-wrap;
  word-wrap: break-word;
  line-height: 1.5;
  max-height: 100px;
  overflow-y: auto;
}
</style>
