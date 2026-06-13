<script setup lang="ts">
import { ref } from 'vue'
import { Clock, Refresh, Close, FolderChecked, Loading, Delete, Link, Upload, User } from '@element-plus/icons-vue'
import type { Snapshot, CommitHistory } from '../api/codingAgent'

defineProps<{
  isOpen: boolean
  snapshots: Snapshot[]
  commitHistory: CommitHistory[]
  isLoadingSnapshots: boolean
  isLoadingHistory: boolean
  formatTime: (iso: string) => string
}>()

const emit = defineEmits<{
  close: []
  refresh: []
  deleteSnapshot: [name: string]
  pushSnapshot: [name: string]
  commit: [message: string]
  push: []
}>()

// 当前 Tab
const activeTab = ref<'snapshots' | 'history'>('snapshots')

// 提交对话框状态
const isCommitDialogOpen = ref(false)
const commitMessage = ref('')

// 打开提交对话框
const handleOpenCommit = () => {
  commitMessage.value = ''
  isCommitDialogOpen.value = true
}

// 提交
const handleCommit = () => {
  if (!commitMessage.value.trim()) return
  emit('commit', commitMessage.value.trim())
  isCommitDialogOpen.value = false
  commitMessage.value = ''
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
          <h3>版本管理</h3>
        </div>
        <div class="history-drawer__header-right">
          <el-button text size="small" @click="emit('refresh')" title="刷新">
            <el-icon><Refresh /></el-icon>
          </el-button>
          <el-button text @click="emit('close')">
            <el-icon><Close /></el-icon>
          </el-button>
        </div>
      </div>

      <!-- Tab 切换 -->
      <el-tabs v-model="activeTab" class="history-drawer__tabs">
        <!-- 快照 Tab -->
        <el-tab-pane label="快照" name="snapshots">
          <template #label>
            <span class="history-drawer__tab-label">
              <el-icon><FolderChecked /></el-icon> 快照
            </span>
          </template>

          <div class="history-drawer__body custom-scrollbar">
            <!-- 加载中 -->
            <div v-if="isLoadingSnapshots" class="history-drawer__loading">
              <el-icon class="is-loading"><Loading /></el-icon>
              <span>加载中...</span>
            </div>

            <!-- 空状态 -->
            <div v-else-if="snapshots.length === 0" class="history-drawer__empty">
              <el-icon :size="32"><FolderChecked /></el-icon>
              <p>暂无快照</p>
            </div>

            <!-- 快照列表 -->
            <div v-else class="history-drawer__timeline">
              <div
                v-for="item in snapshots"
                :key="item.name"
                class="history-drawer__item"
              >
                <div class="history-drawer__dot" :class="{ 'history-drawer__dot--pushed': item.isPushed }" />

                <div class="history-drawer__card">
                  <div class="history-drawer__card-header">
                    <span class="history-drawer__card-name">
                      {{ item.name }}
                    </span>
                    <el-tag v-if="item.isPushed" type="success" size="small" effect="dark">远程</el-tag>
                    <el-tag v-else type="warning" size="small" effect="dark">本地</el-tag>
                  </div>

                  <p class="history-drawer__card-desc">
                    {{ item.message || '没有提供描述' }}
                  </p>

                  <div class="history-drawer__card-footer">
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
                    <div class="history-drawer__card-actions">
                      <el-button
                        v-if="!item.isPushed"
                        type="primary"
                        size="small"
                        text
                        @click="emit('pushSnapshot', item.name)"
                        title="推送到远程"
                      >
                        <el-icon><Upload /></el-icon>
                        <span>推送</span>
                      </el-button>
                      <el-button
                        type="danger"
                        size="small"
                        text
                        @click="emit('deleteSnapshot', item.name)"
                        title="删除快照"
                      >
                        <el-icon><Delete /></el-icon>
                      </el-button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>

        <!-- 提交历史 Tab -->
        <el-tab-pane label="提交历史" name="history">
          <template #label>
            <span class="history-drawer__tab-label">
              <el-icon><Clock /></el-icon> 提交历史
            </span>
          </template>

          <!-- 提交按钮 -->
          <div class="history-drawer__commit-bar">
            <el-button
              type="primary"
              size="small"
              @click="handleOpenCommit"
              style="width: 100%"
            >
              <el-icon><Upload /></el-icon>
              <span>提交并推送</span>
            </el-button>
          </div>

          <div class="history-drawer__body custom-scrollbar">
            <!-- 加载中 -->
            <div v-if="isLoadingHistory" class="history-drawer__loading">
              <el-icon class="is-loading"><Loading /></el-icon>
              <span>加载中...</span>
            </div>

            <!-- 空状态 -->
            <div v-else-if="commitHistory.length === 0" class="history-drawer__empty">
              <el-icon :size="32"><Clock /></el-icon>
              <p>暂无提交记录</p>
            </div>

            <!-- 历史列表 -->
            <div v-else class="history-drawer__timeline">
              <div
                v-for="item in commitHistory"
                :key="item.hash"
                class="history-drawer__item"
              >
                <div class="history-drawer__dot" :class="{ 'history-drawer__dot--pushed': item.isPushed }" />

                <div class="history-drawer__card">
                  <div class="history-drawer__card-header">
                    <span class="history-drawer__card-name history-drawer__card-name--mono">
                      {{ item.hash }}
                    </span>
                    <el-tag v-if="item.isPushed" type="success" size="small" effect="dark">远程</el-tag>
                    <el-tag v-else type="warning" size="small" effect="dark">本地</el-tag>
                  </div>

                  <p class="history-drawer__card-desc">
                    {{ item.message }}
                  </p>

                  <div class="history-drawer__card-footer">
                    <div class="history-drawer__card-meta">
                      <span>
                        <el-icon :size="10"><User /></el-icon>
                        {{ item.author }}
                      </span>
                      <span>
                        <el-icon :size="10"><Clock /></el-icon>
                        {{ formatTime(item.createdAt) }}
                      </span>
                    </div>
                    <el-button
                      v-if="!item.isPushed"
                      type="primary"
                      size="small"
                      text
                      @click="emit('push')"
                      title="推送到远程"
                    >
                      <el-icon><Upload /></el-icon>
                      <span>推送</span>
                    </el-button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </Transition>

  <!-- 提交对话框 -->
  <el-dialog
    v-model="isCommitDialogOpen"
    title="提交并推送"
    width="400px"
    :close-on-click-modal="false"
  >
    <el-form @submit.prevent="handleCommit" label-position="top">
      <el-form-item label="提交说明" required>
        <el-input
          v-model="commitMessage"
          placeholder="feat: 新增用户登录功能"
          autofocus
          @keydown.enter="handleCommit"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="isCommitDialogOpen = false">取消</el-button>
      <el-button
        type="primary"
        :disabled="!commitMessage.trim()"
        @click="handleCommit"
      >
        提交并推送
      </el-button>
    </template>
  </el-dialog>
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
  width: 360px;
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
  padding: 12px 16px;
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

.history-drawer__header-right {
  display: flex;
  align-items: center;
  gap: 0;
}

/* Tabs */
.history-drawer__tabs {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.history-drawer__tabs :deep(.el-tabs__header) {
  margin: 0;
  padding: 0 16px;
  background-color: #161B22;
}

.history-drawer__tabs :deep(.el-tabs__nav-wrap::after) {
  background-color: #30363d;
}

.history-drawer__tabs :deep(.el-tabs__item) {
  color: #8b949e;
}

.history-drawer__tabs :deep(.el-tabs__item.is-active) {
  color: #e6edf3;
}

.history-drawer__tabs :deep(.el-tabs__active-bar) {
  background-color: #3b82f6;
}

.history-drawer__tabs :deep(.el-tabs__content) {
  flex: 1;
  overflow: hidden;
}

.history-drawer__tabs :deep(.el-tab-pane) {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.history-drawer__tab-label {
  display: flex;
  align-items: center;
  gap: 4px;
}

/* 提交按钮栏 */
.history-drawer__commit-bar {
  padding: 12px 16px;
  border-bottom: 1px solid #30363d;
  flex-shrink: 0;
}

/* 列表区域 */
.history-drawer__body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
}

/* 加载状态 */
.history-drawer__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px 0;
  color: #8b949e;
  font-size: 13px;
}

/* 空状态 */
.history-drawer__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 48px 0;
  color: #4B5563;
}

.history-drawer__empty p {
  margin: 0;
  font-size: 13px;
}

/* Timeline */
.history-drawer__timeline {
  position: relative;
  border-left: 2px solid #374151;
  margin-left: 12px;
  padding-left: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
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
  background-color: #f59e0b;
}

.history-drawer__dot--pushed {
  background-color: #10b981;
}

/* 版本卡片 */
.history-drawer__card {
  padding: 12px;
  border-radius: 8px;
  border: 1px solid #30363d;
  background-color: #0d1117;
  transition: border-color 0.2s;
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

.history-drawer__card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.history-drawer__card-name {
  font-size: 14px;
  font-weight: 500;
  color: #c9d1d9;
}

.history-drawer__card-name--mono {
  font-family: 'Cascadia Code', 'Fira Code', Consolas, monospace;
  font-size: 12px;
  color: #60a5fa;
}

.history-drawer__card-desc {
  font-size: 12px;
  color: #8b949e;
  margin-bottom: 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  line-height: 1.5;
  margin-top: 0;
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

/* 卡片底部 */
.history-drawer__card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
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
