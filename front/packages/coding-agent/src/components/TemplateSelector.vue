<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Loading, SuccessFilled, CircleCloseFilled, WarningFilled } from '@element-plus/icons-vue'
import {
  getWorkspaceInitStatus,
  startWorkspaceInit,
  getInitTaskStatus,
  getTemplate,
  deleteTemplate,
  type WorkspaceInitStatus,
  type InitStatus,
  type TemplateInfo
} from '../api/codingAgent'
import { useWorkspaceStore } from '../stores/workspace'
import TemplateUpload from './TemplateUpload.vue'

const props = defineProps<{
  sessionId: string
  userId: string
}>()

const emit = defineEmits<{
  initialized: []
}>()

const workspaceStore = useWorkspaceStore()

// 状态
const initStatus = ref<WorkspaceInitStatus | null>(null)
const taskStatus = ref<InitStatus | null>(null)
const templateInfo = ref<TemplateInfo | null>(null)
const isLoading = ref(true) // 初始为 true，等待加载完成
const isStarting = ref(false)
const showUpload = ref(false) // 默认不显示上传区域

// 轮询定时器
let pollTimer: ReturnType<typeof setInterval> | null = null
// 是否正在轮询
let isPolling = false

// 是否已初始化
const isInitialized = computed(() => initStatus.value?.isInited ?? false)

// 是否有运行中的任务
const hasRunningTask = computed(() => initStatus.value?.hasRunningTask ?? false)

// 是否有模板
const hasTemplate = computed(() => templateInfo.value !== null)

// 调试：监控状态变化
watch([isInitialized, hasRunningTask, () => taskStatus.value?.status], ([inited, running, taskSt]) => {
  console.log('[TemplateSelector] 状态变化:', { isInitialized: inited, hasRunningTask: running, taskStatus: taskSt })
}, { immediate: true })

// 检查用户是否有模板
const checkTemplate = async () => {
  if (!props.userId) {
    console.warn('[TemplateSelector] userId 为空，跳过检查模板')
    return
  }

  try {
    templateInfo.value = await getTemplate(props.userId)
    console.log('[TemplateSelector] 模板信息:', templateInfo.value)

    // 如果有模板，隐藏上传区域；如果没有模板，显示上传区域
    if (templateInfo.value) {
      showUpload.value = false
    } else {
      showUpload.value = true
    }
  } catch (error) {
    console.error('[TemplateSelector] 检查模板失败:', error)
    templateInfo.value = null
    showUpload.value = true
  }
}

// 加载初始化状态
const loadInitStatus = async () => {
  console.log('[TemplateSelector] loadInitStatus 开始, sessionId:', props.sessionId, 'userId:', props.userId)

  if (!props.sessionId) {
    console.warn('[TemplateSelector] sessionId 为空，跳过加载')
    isLoading.value = false
    return
  }

  isLoading.value = true

  // 设置超时保护，防止永久加载
  const timeoutId = setTimeout(() => {
    console.warn('[TemplateSelector] 加载超时，强制结束加载状态')
    isLoading.value = false
  }, 10000) // 10秒超时

  try {
    // 同时检查模板和初始化状态
    const results = await Promise.allSettled([
      checkTemplate(),
      (async () => {
        const status = await getWorkspaceInitStatus(props.sessionId)
        console.log('[TemplateSelector] 初始化状态:', status)
        initStatus.value = status

        // 如果有运行中的任务，获取任务详情并启动轮询
        if (status?.hasRunningTask && status.runningTask) {
          taskStatus.value = status.runningTask
          startPolling()
        } else if (!status?.isInited) {
          // 未初始化，检查是否有失败的任务
          const taskStatusResult = await getInitTaskStatus(props.sessionId)
          if (taskStatusResult) {
            taskStatus.value = taskStatusResult
            // 如果任务正在运行中，启动轮询
            if (taskStatusResult.status === 'pending' || taskStatusResult.status === 'running') {
              startPolling()
            }
          }
        }
      })()
    ])

    // 检查是否有失败的 Promise
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(`[TemplateSelector] Promise ${index} 失败:`, result.reason)
      }
    })
  } catch (error) {
    console.error('[TemplateSelector] 加载初始化状态失败:', error)
  } finally {
    clearTimeout(timeoutId)
    console.log('[TemplateSelector] loadInitStatus 完成, isLoading 设为 false')
    isLoading.value = false
  }
}

// 删除模板
const handleDeleteTemplate = async () => {
  if (!props.userId) return

  try {
    await deleteTemplate(props.userId)
    templateInfo.value = null
    showUpload.value = true
    ElMessage.success('模板已删除')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '删除失败')
  }
}

// 启动初始化任务
const handleStartInit = async () => {
  console.log('[TemplateSelector] 启动初始化:', {
    sessionId: props.sessionId,
    userId: props.userId,
    sessionIdType: typeof props.sessionId,
    userIdType: typeof props.userId
  })

  if (!props.sessionId || !props.userId) {
    const missing = []
    if (!props.sessionId) missing.push('sessionId')
    if (!props.userId) missing.push('userId')
    ElMessage.error(`信息不完整，缺少: ${missing.join(', ')}。请确保已登录。`)
    return
  }

  isStarting.value = true
  try {
    await startWorkspaceInit(props.sessionId, props.userId)
    ElMessage.success('初始化任务已启动')

    // 立即设置任务状态为运行中，显示动画
    taskStatus.value = {
      taskId: props.sessionId,
      sessionId: props.sessionId,
      status: 'running',
      createdAt: new Date().toISOString()
    }

    // 启动轮询
    startPolling()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '启动初始化失败')
  } finally {
    isStarting.value = false
  }
}

// 开始轮询任务状态
const startPolling = () => {
  if (isPolling) {
    console.log('[TemplateSelector] 已在轮询中，跳过')
    return
  }
  stopPolling()
  isPolling = true
  pollTimer = setInterval(async () => {
    try {
      const status = await getInitTaskStatus(props.sessionId)
      console.log('[TemplateSelector] 轮询任务状态:', status)

      if (status) {
        taskStatus.value = status

        // 任务完成，停止轮询并更新状态
        if (status.status === 'completed') {
          stopPolling()
          // 更新初始化状态
          initStatus.value = {
            isInited: true,
            hasRunningTask: false
          }
          workspaceStore.setWorkspaceInited()
          emit('initialized')
          ElMessage.success('工作空间初始化完成！')
        }
        // 任务失败，停止轮询（保持当前状态显示失败）
        else if (status.status === 'failed') {
          stopPolling()
          // 更新状态为非运行中
          if (initStatus.value) {
            initStatus.value.hasRunningTask = false
          }
          ElMessage.error(`初始化失败: ${status.error || '未知错误'}`)
        }
      }
    } catch (error) {
      console.error('[TemplateSelector] 轮询任务状态失败:', error)
    }
  }, 2000) // 每2秒轮询一次
}

// 停止轮询
const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
  isPolling = false
}

// 模板上传成功
const handleTemplateUploaded = async () => {
  // 重新检查模板
  await checkTemplate()
  showUpload.value = false
}

// 监听 sessionId 变化
watch(() => props.sessionId, (newVal, oldVal) => {
  console.log('[TemplateSelector] sessionId 变化:', oldVal, '->', newVal)
  if (newVal) {
    loadInitStatus()
  }
})

onMounted(() => {
  console.log('[TemplateSelector] onMounted, sessionId:', props.sessionId, 'userId:', props.userId)
  loadInitStatus()
})

onUnmounted(() => {
  stopPolling()
})
</script>

<template>
  <div class="template-selector">
    <!-- 加载中 -->
    <div v-if="isLoading" class="template-selector__loading">
      <el-icon class="is-loading" :size="24"><Loading /></el-icon>
      <span>检查初始化状态...</span>
    </div>

    <!-- 已初始化 -->
    <div v-else-if="isInitialized" class="template-selector__initialized">
      <el-icon :size="48" color="#67c23a"><SuccessFilled /></el-icon>
      <h3>工作空间已就绪</h3>
      <p>可以开始编码了</p>
    </div>

    <!-- 任务失败 -->
    <div v-else-if="taskStatus?.status === 'failed'" class="template-selector__task">
      <div class="template-selector__task-status">
        <el-icon :size="48" color="#f56c6c">
          <CircleCloseFilled />
        </el-icon>
        <h3>初始化失败</h3>
        <p class="template-selector__error">{{ taskStatus.error || '未知错误' }}</p>
      </div>

      <div class="template-selector__actions">
        <el-button type="primary" @click="handleStartInit" :loading="isStarting">
          重新初始化
        </el-button>
        <el-button @click="showUpload = true">
          更换模板
        </el-button>
      </div>
    </div>

    <!-- 有运行中的任务 -->
    <div v-else-if="hasRunningTask || taskStatus?.status === 'running' || taskStatus?.status === 'pending'" class="template-selector__task">
      <div class="template-selector__task-status">
        <!-- 动画圆环 -->
        <div class="template-selector__spinner">
          <div class="template-selector__spinner-ring"></div>
          <el-icon :size="32" color="#409eff">
            <Loading />
          </el-icon>
        </div>
        <h3 class="template-selector__animating-text">
          {{ taskStatus?.status === 'pending' ? '任务等待中' : '正在初始化工作空间' }}
          <span class="template-selector__dots">
            <span>.</span><span>.</span><span>.</span>
          </span>
        </h3>
        <p>正在解压模板并安装依赖，请稍候</p>
        <!-- 进度提示 -->
        <div class="template-selector__progress-hint">
          <div class="template-selector__pulse"></div>
          <span>处理中</span>
        </div>
      </div>
    </div>

    <!-- 未初始化，需要上传或选择模板 -->
    <div v-else class="template-selector__select">
      <!-- 没有模板，显示上传提示 -->
      <template v-if="!hasTemplate">
        <el-icon :size="48" color="#e6a23c"><WarningFilled /></el-icon>
        <h3>需要上传模板</h3>
        <p>当前没有可用的项目模板，请先上传模板才能初始化工作空间</p>
      </template>

      <!-- 有模板，显示初始化选项 -->
      <template v-else>
        <el-icon :size="48" color="#67c23a"><SuccessFilled /></el-icon>
        <h3>模板已就绪</h3>
        <p>已上传模板: {{ templateInfo?.fileName }}</p>
        <el-button type="danger" text size="small" @click="handleDeleteTemplate" style="margin-top: 4px">
          删除模板
        </el-button>
      </template>

      <!-- 上传模板区域 -->
      <div v-if="showUpload" class="template-selector__upload">
        <TemplateUpload :user-id="userId" @uploaded="handleTemplateUploaded" />
        <el-button v-if="hasTemplate" text @click="showUpload = false" style="margin-top: 8px">
          取消更换
        </el-button>
      </div>

      <!-- 操作按钮 -->
      <div v-else class="template-selector__actions">
        <el-button
          v-if="hasTemplate"
          type="primary"
          @click="handleStartInit"
          :loading="isStarting"
        >
          开始初始化工作空间
        </el-button>
        <el-button @click="showUpload = true">
          {{ hasTemplate ? '更换模板' : '上传模板' }}
        </el-button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.template-selector {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  text-align: center;
  min-height: 300px;
}

.template-selector__loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  color: #8b949e;
}

.template-selector__initialized {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.template-selector__initialized h3 {
  margin: 0;
  font-size: 20px;
  color: #67c23a;
}

.template-selector__initialized p {
  margin: 0;
  color: #8b949e;
}

.template-selector__task {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
}

.template-selector__task-status {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.template-selector__task-status h3 {
  margin: 0;
  font-size: 18px;
  color: #e6edf3;
}

.template-selector__task-status p {
  margin: 0;
  color: #8b949e;
  font-size: 14px;
}

/* 旋转动画圆环 */
.template-selector__spinner {
  position: relative;
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.template-selector__spinner-ring {
  position: absolute;
  width: 100%;
  height: 100%;
  border: 3px solid transparent;
  border-top-color: #409eff;
  border-radius: 50%;
  animation: spin 1.5s linear infinite;
}

.template-selector__spinner-ring::before {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  right: 3px;
  bottom: 3px;
  border: 3px solid transparent;
  border-top-color: #67c23a;
  border-radius: 50%;
  animation: spin 2s linear infinite reverse;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* 动态省略号 */
.template-selector__animating-text {
  display: flex;
  align-items: center;
}

.template-selector__dots span {
  opacity: 0;
  animation: dotFlash 1.5s infinite;
  font-size: 24px;
  line-height: 1;
}

.template-selector__dots span:nth-child(1) { animation-delay: 0s; }
.template-selector__dots span:nth-child(2) { animation-delay: 0.3s; }
.template-selector__dots span:nth-child(3) { animation-delay: 0.6s; }

@keyframes dotFlash {
  0%, 20% { opacity: 0; }
  50% { opacity: 1; }
  80%, 100% { opacity: 0; }
}

/* 脉冲动画 */
.template-selector__progress-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #409eff;
  font-size: 12px;
  margin-top: 8px;
}

.template-selector__pulse {
  width: 8px;
  height: 8px;
  background-color: #409eff;
  border-radius: 50%;
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.5;
    transform: scale(1.2);
  }
}

.template-selector__select {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: 100%;
  max-width: 400px;
}

.template-selector__select h3 {
  margin: 0;
  font-size: 20px;
  color: #e6edf3;
}

.template-selector__select p {
  margin: 0;
  color: #8b949e;
}

.template-selector__upload {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 16px;
}

.template-selector__actions {
  display: flex;
  gap: 12px;
  margin-top: 16px;
}
</style>
