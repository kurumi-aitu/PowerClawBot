<script setup lang="ts">
import type { Snapshot } from '../stores/snapshot'

defineProps<{
  isOpen: boolean
  snapshots: Snapshot[]
  loading: boolean
}>()

const emit = defineEmits<{
  close: []
  restore: [name: string]
  delete: [name: string]
}>()

// 格式化时间
const formatTime = (dateStr: string) => {
  try {
    const date = new Date(dateStr)
    return date.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return dateStr
  }
}
</script>

<template>
  <!-- 遮罩层 -->
  <Transition name="fade">
    <div
      v-if="isOpen"
      class="history-drawer__overlay"
      @click="emit('close')"
    />
  </Transition>

  <!-- 抽屉面板 -->
  <Transition name="slide">
    <div v-if="isOpen" class="history-drawer">
      <!-- 面板头部 -->
      <div class="history-drawer__header">
        <div class="history-drawer__header-left">
          <el-icon><Clock /></el-icon>
          <h3>快照列表</h3>
        </div>
        <el-button text @click="emit('close')">
          <el-icon><Close /></el-icon>
        </el-button>
      </div>

      <!-- 加载状态 -->
      <div v-if="loading" class="history-drawer__loading">
        <el-icon class="is-loading"><Loading /></el-icon>
        <span>加载中...</span>
      </div>

      <!-- 空状态 -->
      <div v-else-if="snapshots.length === 0" class="history-drawer__empty">
        <el-icon :size="32"><FolderOpened /></el-icon>
        <p>暂无快照</p>
        <p class="history-drawer__empty-hint">点击"保存快照"创建第一个版本</p>
      </div>

      <!-- Timeline 列表 -->
      <div v-else class="history-drawer__body custom-scrollbar">
        <div class="history-drawer__timeline">
          <div
            v-for="item in snapshots"
            :key="item.name"
            class="history-drawer__item"
          >
            <!-- Timeline 圆点 -->
            <div class="history-drawer__dot" />

            <!-- 版本卡片 -->
            <div class="history-drawer__card">
              <div class="history-drawer__card-header">
                <span class="history-drawer__card-name">
                  {{ item.name }}
                </span>
              </div>

              <p class="history-drawer__card-desc">
                {{ item.message || '没有提供版本描述' }}
              </p>

              <div class="history-drawer__card-meta">
                <span>
                  <el-icon :size="10"><Clock /></el-icon>
                  {{ formatTime(item.createdAt) }}
                </span>
                <span>
                  <el-icon :size="10"><Link /></el-icon>
                  {{ item.commitHash }}
                </span>
              </div>

              <!-- 操作按钮 -->
              <div class="history-drawer__card-actions">
                <el-button
                  type="primary"
                  text
                  size="small"
                  @click="emit('restore', item.name)"
                >
                  切换此快照
                </el-button>
                <el-button
                  type="danger"
                  text
                  size="small"
                  @click="emit('delete', item.name)"
                >
                  删除
                </el-button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* 遮罩层 */
.history-drawer__overlay {
  position: absolute;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.2);
  z-index: 20;
}

/* 抽屉面板 */
.history-drawer {
  position: absolute;
  top: 0;
  right: 0;
  width: 320px;
  height: 100%;
  background-color: #161B22;
  border-left: 1px solid #30363d;
  display: flex;
  flex-direction: column;
  box-shadow: -20px 0 50px rgba(0, 0, 0, 0.5);
  z-index: 30;
}

/* 头部 */
.history-drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid #30363d;
  flex-shrink: 0;
}

.history-drawer__header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #8b949e;
}

.history-drawer__header-left h3 {
  font-size: 14px;
  font-weight: 600;
  color: #e6edf3;
  margin: 0;
}

/* 加载状态 */
.history-drawer__loading {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #8b949e;
  font-size: 14px;
}

/* 空状态 */
.history-drawer__empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #8b949e;
}

.history-drawer__empty p {
  margin: 0;
  font-size: 14px;
}

.history-drawer__empty-hint {
  font-size: 12px !important;
  color: #6b7280;
}

/* 列表区域 */
.history-drawer__body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

.history-drawer__timeline {
  position: relative;
  border-left: 2px solid #374151;
  margin-left: 12px;
  padding-left: 24px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding-bottom: 16px;
}

/* Timeline 项目 */
.history-drawer__item {
  position: relative;
}

/* Timeline 圆点 */
.history-drawer__dot {
  position: absolute;
  left: -33px;
  top: 4px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 4px solid #161B22;
  background-color: #3b82f6;
}

/* 版本卡片 */
.history-drawer__card {
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #30363d;
  background-color: #0d1117;
  transition: all 0.2s;
}

.history-drawer__item:hover .history-drawer__card {
  border-color: #4B5563;
}

.history-drawer__card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
}

.history-drawer__card-name {
  font-size: 14px;
  font-weight: 500;
  color: #60a5fa;
}

.history-drawer__card-desc {
  font-size: 12px;
  color: #6b7280;
  margin-bottom: 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.5;
}

.history-drawer__card-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 10px;
  color: #4B5563;
}

.history-drawer__card-meta span {
  display: flex;
  align-items: center;
  gap: 4px;
}

.history-drawer__card-actions {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #30363d;
  display: flex;
  gap: 8px;
}

/* 过渡动画 */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-enter-active,
.slide-leave-active {
  transition: transform 0.3s ease-in-out;
}

.slide-enter-from,
.slide-leave-to {
  transform: translateX(100%);
}
</style>
