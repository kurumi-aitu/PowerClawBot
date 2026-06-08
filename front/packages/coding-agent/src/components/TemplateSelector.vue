<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Loading, SuccessFilled, CircleCloseFilled, Upload, WarningFilled } from '@element-plus/icons-vue'
import {
  getWorkspaceInitStatus,
  startWorkspaceInit,
  getInitTaskStatus,
  getTemplate,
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
const isLoading = ref(false)
const isStarting = ref(false)
const showUpload = ref(true) // 默认显示上传区域，因为需要先检查模板

// 轮询定时器
let pollTimer: ReturnType<typeof setInterval> | null = null

// 是否已初始化
const isInitialized = computed(() => initStatus.value?.isInited ?? false)

// 是否有运行中的任务
const hasRunningTask = computed(() => initStatus.value?.hasRunningTask ?? false)

// 是否有模板
const hasTemplate = computed(() => templateInfo.value !== null)

// 任务状态文本
const taskStatusText = computed(() => {
  if (!taskStatus.value) return ''

  switch (taskStatus.value.status) {
    case 'pending':
      return '任务等待中...'
    case 'running':
      return '正在初始化工作空间...'
    case 'completed':
      return '初始化完成！'
    case 'failed':
      return `初始化失败: ${taskStatus.value.error || '未知错误'}`
    default:
      return ''
  }
})

// 任务状态图标
const taskStatusIcon = computed(() => {
  if (!taskStatus.value) return null

  switch (taskStatus.value.status) {
    case 'pending':
    case 'running':
      return Loading
    case 'completed':
      return SuccessFilled
    case 'failed':
      return CircleCloseFilled
    default:
      return null
  }
})

// 任务状态类型
const taskStatusType = computed(() => {
  if (!taskStatus.value) return 'info'

  switch (taskStatus.value.status) {
    case 'pending':
    case 'running':
      return 'warning'
    case 'completed':
      return 'success'
    case 'failed':
      return 'danger'
    default:
      return 'info'
  }
})

// 检查用户是否有模板
const checkTemplate = async () => {
  if (!props.userId) return

  try {
    templateInfo.value = await getTemplate(props.userId)
    // 如果有模板，隐藏上传区域
    if (templateInfo.value) {
      showUpload.value = false
    }
  } catch (error) {
    console.error('[TemplateSelector] 检查模板失败:', error)
    templateInfo.value = null
  }
}

// 加载初始化状态
const loadInitStatus = async () => {
  if (!props.sessionId) return

  isLoading.value = true
  try {
    // 同时检查模板和初始化状态
    await Promise.all([
      checkTemplate(),
      (async () => {
        initStatus.value = await getWorkspaceInitStatus(props.sessionId)

        // 如果有运行中的任务，获取任务详情
        if (initStatus.value?.hasRunningTask && initStatus.value.runningTask) {
          taskStatus.value = initStatus.value.runningTask
          startPolling()
        } else if (initStatus.value?.isInited) {
          // 已初始化，停止轮询
          stopPolling()
        }
      })()
    ])
  } catch (error) {
    console.error('[TemplateSelector] 加载初始化状态失败:', error)
  } finally {
    isLoading.value = false
  }
}

// 启动初始化任务
const handleStartInit = async () => {
  if (!props.sessionId || !props.userId) {
    ElMessage.error('会话或用户信息不完整')
    return
  }

  isStarting.value = true
  try {
    await startWorkspaceInit(props.sessionId, props.userId)
    ElMessage.success('初始化任务已启动')

    // 获取任务状态并开始轮询
    await loadInitStatus()
    startPolling()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '启动初始化失败')
  } finally {
    isStarting.value = false
  }
}

// 开始轮询任务状态
const startPolling = () => {
  stopPolling()
  pollTimer = setInterval(async () => {
    try {
      const status = await getInitTaskStatus(props.sessionId)
      if (status) {
        taskStatus.value = status

        // 任务完成或失败，停止轮询并刷新状态
        if (status.status === 'completed' || status.status === 'failed') {
          stopPolling()
          await loadInitStatus()

          if (status.status === 'completed') {
            // 更新 store 中的状态
            workspaceStore.setWorkspaceInited()
            emit('initialized')
          }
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
}

// 模板上传成功
const handleTemplateUploaded = async () => {
  // 重新检查模板
  await checkTemplate()
  showUpload.value = false
}

// 监听 sessionId 变化
watch(() => props.sessionId, () => {
  loadInitStatus()
})

onMounted(() => {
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

    <!-- 有运行中的任务 -->
    <div v-else-if="hasRunningTask" class="template-selector__task">
      <div class="template-selector__task-status">
        <el-icon
          :size="48"
          :class="{ 'is-loading': taskStatus?.status === 'running' || taskStatus?.status === 'pending' }"
          :color="taskStatusType === 'success' ? '#67c23a' : taskStatusType === 'danger' ? '#f56c6c' : '#e6a23c'"
        >
          <component :is="taskStatusIcon" v-if="taskStatusIcon" />
        </el-icon>
        <h3>{{ taskStatusText }}</h3>
        <p v-if="taskStatus?.status === 'running'">正在解压模板并安装依赖，请稍候...</p>
        <p v-else-if="taskStatus?.status === 'pending'">任务已加入队列，等待执行...</p>
      </div>

      <!-- 失败时显示重试按钮 -->
      <el-button
        v-if="taskStatus?.status === 'failed'"
        type="primary"
        @click="handleStartInit"
        :loading="isStarting"
      >
        重新初始化
      </el-button>
    </div>

    <!-- 未初始化，没有模板 -->
    <div v-else-if="!hasTemplate && !showUpload" class="template-selector__select">
      <el-icon :size="48" color="#e6a23c"><WarningFilled /></el-icon>
      <h3>需要上传模板</h3>
      <p>当前没有可用的项目模板，请先上传模板才能初始化工作空间</p>

      <el-button type="primary" @click="showUpload = true" style="margin-top: 16px">
        <el-icon><Upload /></el-icon>
        <span>上传模板</span>
      </el-button>
    </div>

    <!-- 未初始化，上传模板区域 -->
    <div v-else-if="showUpload" class="template-selector__select">
      <el-icon :size="48" color="#409eff"><Upload /></el-icon>
      <h3>上传项目模板</h3>
      <p>请上传 .rar 或 .zip 格式的模板文件</p>

      <div class="template-selector__upload">
        <TemplateUpload :user-id="userId" @uploaded="handleTemplateUploaded" />
      </div>
    </div>

    <!-- 未初始化，有模板，可以初始化 -->
    <div v-else class="template-selector__select">
      <el-icon :size="48" color="#67c23a"><SuccessFilled /></el-icon>
      <h3>模板已就绪</h3>
      <p>已上传模板: {{ templateInfo?.fileName }}</p>

      <div class="template-selector__actions">
        <el-button type="primary" @click="handleStartInit" :loading="isStarting">
          开始初始化工作空间
        </el-button>
        <el-button @click="showUpload = true">
          更换模板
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
  gap: 12px;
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
