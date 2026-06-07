<script setup lang="ts">
// 版本快照类型
interface Version {
  id: string
  name: string
  desc: string
  time: string
  active: boolean
  code: string
}

defineProps<{
  isOpen: boolean
  versions: Version[]
}>()

const emit = defineEmits<{
  close: []
  restore: [id: string]
}>()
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
          <h3>版本历史</h3>
        </div>
        <el-button text @click="emit('close')">
          <el-icon><Close /></el-icon>
        </el-button>
      </div>

      <!-- Timeline 列表 -->
      <div class="history-drawer__body custom-scrollbar">
        <div class="history-drawer__timeline">
          <div
            v-for="item in versions"
            :key="item.id"
            class="history-drawer__item"
            :class="{ 'history-drawer__item--active': item.active }"
          >
            <!-- Timeline 圆点 -->
            <div
              class="history-drawer__dot"
              :class="{ 'history-drawer__dot--active': item.active }"
            />

            <!-- 版本卡片 -->
            <div
              class="history-drawer__card"
              :class="{ 'history-drawer__card--active': item.active }"
            >
              <div class="history-drawer__card-header">
                <span
                  class="history-drawer__card-name"
                  :class="{ 'history-drawer__card-name--active': item.active }"
                >
                  {{ item.name }}
                </span>
                <el-tag v-if="item.active" size="small" type="primary">Current</el-tag>
              </div>

              <p class="history-drawer__card-desc">
                {{ item.desc || '没有提供版本描述' }}
              </p>

              <div class="history-drawer__card-meta">
                <span>
                  <el-icon :size="10"><Clock /></el-icon>
                  {{ item.time }}
                </span>
                <span>
                  <el-icon :size="10"><Link /></el-icon>
                  {{ item.id }}
                </span>
              </div>

              <!-- 非当前版本：显示恢复按钮 -->
              <div v-if="!item.active" class="history-drawer__card-actions">
                <el-button
                  type="primary"
                  text
                  size="small"
                  @click="emit('restore', item.id)"
                >
                  恢复此版本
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
  cursor: pointer;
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
  background-color: #4B5563;
  transition: background-color 0.2s;
}

.history-drawer__item:hover .history-drawer__dot {
  background-color: #9ca3af;
}

.history-drawer__dot--active {
  background-color: #3b82f6;
}

.history-drawer__item:hover .history-drawer__dot--active {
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

.history-drawer__card--active {
  background-color: rgba(37, 99, 235, 0.1);
  border-color: rgba(37, 99, 235, 0.3);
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
  color: #c9d1d9;
}

.history-drawer__card-name--active {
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
