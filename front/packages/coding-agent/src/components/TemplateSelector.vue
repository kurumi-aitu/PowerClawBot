<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Loading, SuccessFilled, CircleCloseFilled, WarningFilled } from '@element-plus/icons-vue'
import {
  getWorkspaceInitStatus,
  getInitTaskStatus,
  listTemplates,
  deleteTemplate,
  initWorkspaceSSE,
  type WorkspaceInitStatus,
  type InitStatus,
  type TemplateInfo,
  type InitStepEvent
} from '../api/codingAgent'
import { useWorkspaceStore } from '../stores/workspace'
import TemplateUpload from './TemplateUpload.vue'

const props = defineProps<{
  sessionId: string
}>()

const emit = defineEmits<{
  initialized: []
}>()

const workspaceStore = useWorkspaceStore()

// 状态
const initStatus = ref<WorkspaceInitStatus | null>(null)
const taskStatus = ref<InitStatus | null>(null)
const templateInfo = ref<TemplateInfo | null>(null)
const isLoading = ref(true)
const isStarting = ref(false)
const showUpload = ref(false)

// SSE 步骤列表
const initSteps = ref<InitStepEvent[]>([])
// SSE 控制器实例
let sseController: AbortController | null = null

// 是否已初始化
const isInitialized = computed(() => initStatus.value?.isInited ?? false)

// 是否有运行中的任务
const hasRunningTask = computed(() => initStatus.value?.hasRunningTask ?? false)

// 是否有模板
const hasTemplate = computed(() => templateInfo.value !== null)

// 当前正在执行的步骤文案
const currentStepMessage = computed(() => {
  const running = initSteps.value.find(s => s.status === 'running')
  return running?.message || running?.step || '正在初始化...'
})

// 检查用户是否有模板
const checkTemplate = async () => {
  try {
    const templates = await listTemplates()
    if (templates && templates.length > 0) {
      templateInfo.value = templates[0]
      showUpload.value = false
    } else {
      templateInfo.value = null
      showUpload.value = true
    }
  } catch {
    templateInfo.value = null
    showUpload.value = true
  }
}

// 加载初始化状态
const loadInitStatus = async () => {
  if (!props.sessionId) {
    isLoading.value = false
    return
  }

  isLoading.value = true

  const timeoutId = setTimeout(() => {
    isLoading.value = false
  }, 10000)

  try {
    const results = await Promise.allSettled([
      checkTemplate(),
      (async () => {
        const status = await getWorkspaceInitStatus(props.sessionId)
        initStatus.value = status

        // 同步工作空间初始化状态到 store（让 ChatPanel 等依赖方感知）
        if (status?.isInited) {
          workspaceStore.setWorkspaceInited()
        }

        // 如果有运行中的任务，SSE 已断开则显示任务状态
        if (status?.hasRunningTask && status.runningTask) {
          taskStatus.value = status.runningTask
        } else if (!status?.isInited) {
          const taskStatusResult = await getInitTaskStatus(props.sessionId)
          if (taskStatusResult) {
            taskStatus.value = taskStatusResult
          }
        }
      })()
    ])

    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        console.error(`[TemplateSelector] Promise ${index} 失败:`, result.reason)
      }
    })
  } catch (error) {
    console.error('[TemplateSelector] 加载初始化状态失败:', error)
  } finally {
    clearTimeout(timeoutId)
    isLoading.value = false
  }
}

// 删除模板
const handleDeleteTemplate = async () => {
  if (!templateInfo.value) return

  try {
    await deleteTemplate(templateInfo.value.templateId)
    templateInfo.value = null
    showUpload.value = true
    ElMessage.success('模板已删除')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '删除失败')
  }
}

// 通过 SSE 启动初始化任务
const handleStartInit = () => {
  if (!props.sessionId) {
    ElMessage.error('会话信息不完整')
    return
  }

  isStarting.value = true
  initSteps.value = []

  // 设置任务状态为运行中
  taskStatus.value = {
    taskId: props.sessionId,
    sessionId: props.sessionId,
    status: 'running',
    createdAt: new Date().toISOString()
  }

  sseController = initWorkspaceSSE(
    props.sessionId,
    // onStep
    (event) => {
      const existing = initSteps.value.find(s => s.step === event.step)
      if (existing) {
        Object.assign(existing, event)
      } else {
        initSteps.value.push(event)
      }
      isStarting.value = false
    },
    // onDone
    () => {
      isStarting.value = false
      initStatus.value = { isInited: true, hasRunningTask: false }
      workspaceStore.setWorkspaceInited()
      emit('initialized')
      ElMessage.success('工作空间初始化完成！')
      sseController = null
    },
    // onError
    (error) => {
      isStarting.value = false
      taskStatus.value = {
        ...taskStatus.value!,
        status: 'failed',
        error
      }
      if (initStatus.value) {
        initStatus.value.hasRunningTask = false
      }
      ElMessage.error(`初始化失败: ${error}`)
      sseController = null
    }
  )
}

// 模板上传成功
const handleTemplateUploaded = async () => {
  await checkTemplate()
  showUpload.value = false
}

// 监听 sessionId 变化
watch(() => props.sessionId, (newVal, oldVal) => {
  if (newVal && newVal !== oldVal) {
    // 切换会话时取消 SSE 请求
    if (sseController) {
      sseController.abort()
      sseController = null
    }
    initSteps.value = []
    loadInitStatus()
  }
})

onMounted(() => {
  loadInitStatus()
})

onUnmounted(() => {
  if (sseController) {
    sseController.abort()
    sseController = null
  }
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
          {{ currentStepMessage }}
          <span class="template-selector__dots">
            <span>.</span><span>.</span><span>.</span>
          </span>
        </h3>

        <!-- 步骤列表 -->
        <div v-if="initSteps.length > 0" class="template-selector__steps">
          <div
            v-for="step in initSteps"
            :key="step.step"
            class="template-selector__step"
            :class="{
              'template-selector__step--running': step.status === 'running',
              'template-selector__step--completed': step.status === 'completed',
              'template-selector__step--failed': step.status === 'failed'
            }"
          >
            <el-icon v-if="step.status === 'running'" class="is-loading" :size="16"><Loading /></el-icon>
            <el-icon v-else-if="step.status === 'completed'" :size="16" color="#67c23a"><SuccessFilled /></el-icon>
            <el-icon v-else-if="step.status === 'failed'" :size="16" color="#f56c6c"><CircleCloseFilled /></el-icon>
            <span class="template-selector__step-name">{{ step.step }}</span>
            <span v-if="step.message && step.status !== 'failed'" class="template-selector__step-msg">{{ step.message }}</span>
            <span v-if="step.error" class="template-selector__step-error">{{ step.error }}</span>
          </div>
        </div>

        <!-- 无步骤时的默认提示 -->
        <p v-else>正在解压模板并安装依赖，请稍候</p>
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
        <TemplateUpload @uploaded="handleTemplateUploaded" />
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

/* 步骤列表 */
.template-selector__steps {
  width: 100%;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;
  text-align: left;
}

.template-selector__step {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.04);
  font-size: 13px;
  color: #8b949e;
  transition: all 0.3s;
}

.template-selector__step--running {
  background: rgba(64, 158, 255, 0.1);
  color: #409eff;
}

.template-selector__step--completed {
  color: #67c23a;
}

.template-selector__step--failed {
  background: rgba(245, 108, 108, 0.1);
  color: #f56c6c;
}

.template-selector__step-name {
  font-weight: 500;
  min-width: 80px;
}

.template-selector__step-msg {
  color: #a0a8b4;
  font-size: 12px;
}

.template-selector__step-error {
  color: #f56c6c;
  font-size: 12px;
}
</style>
