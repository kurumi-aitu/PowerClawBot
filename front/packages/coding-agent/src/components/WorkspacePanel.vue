<script setup lang="ts">
import { ref, computed, watch, inject } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  DArrowLeft, DArrowRight, Loading, Refresh, SetUp,
  Monitor as MonitorIcon, Iphone, FolderChecked, Clock, Link, FullScreen, WarningFilled, SwitchButton
} from '@element-plus/icons-vue'
import { useChatStore } from '@xyxandwxx/agent-chat'
import {
  getSnapshots, createSnapshot, deleteSnapshot, pushSnapshot,
  getHistory, commitAndPush, pushCommits, getPreviewUrl, buildProject, logout,
  type Snapshot, type CommitHistory
} from '../api/codingAgent'
import { useWorkspaceStore } from '../stores/workspace'
import HistoryDrawer from './HistoryDrawer.vue'
import SaveSnapshotModal from './SaveSnapshotModal.vue'
import TemplateSelector from './TemplateSelector.vue'

defineProps<{
  isSidebarOpen: boolean
}>()

const emit = defineEmits<{
  toggleSidebar: []
}>()

const router = useRouter()
const chatStore = useChatStore()
const workspaceStore = useWorkspaceStore()
const checkLoginStatus = inject<() => void>('checkLoginStatus')

// 从 localStorage 获取用户名
const username = computed(() => {
  try {
    const userInfo = localStorage.getItem('power_claw_user_info')
    if (userInfo) {
      const parsed = JSON.parse(userInfo)
      return parsed.username || parsed.id || '用户'
    }
  } catch {}
  return '用户'
})

// 状态
const deviceView = ref<'desktop' | 'mobile'>('desktop')
const isHistoryOpen = ref(false)
const isSaveModalOpen = ref(false)
const isLoadingSnapshots = ref(false)
const isLoadingHistory = ref(false)

// 快照列表（来自后端）
const snapshots = ref<Snapshot[]>([])

// 提交历史列表（来自后端）
const commitHistory = ref<CommitHistory[]>([])

// 预览 URL（从后端动态获取）
const previewUrl = ref('')
const isLoadingPreview = ref(false)

// 地址栏显示的 URL（去掉协议前缀）
const displayUrl = computed(() => {
  if (!previewUrl.value) return 'localhost'
  try {
    const url = new URL(previewUrl.value)
    return url.host + url.pathname
  } catch {
    return previewUrl.value
  }
})

// 用户是否绑定了智能体（从 localStorage 获取）
const hasAgent = computed(() => {
  try {
    const userInfo = localStorage.getItem('power_claw_user_info')
    if (userInfo) {
      const parsed = JSON.parse(userInfo)
      return !!parsed.agent
    }
  } catch {}
  return false
})

// 从 store 获取工作空间初始化状态
const isWorkspaceInited = computed(() => workspaceStore.isWorkspaceInited)
const isCheckingInit = computed(() => workspaceStore.isCheckingInit)

// 调试：监控状态变化
watch([isWorkspaceInited, isCheckingInit], ([inited, checking]) => {
  console.log('[WorkspacePanel] 状态变化:', { isWorkspaceInited: inited, isCheckingInit: checking })
}, { immediate: true })

// 处理初始化完成
const handleInitialized = () => {
  workspaceStore.setWorkspaceInited()
  ElMessage.success('工作空间初始化完成！')
  // 获取预览地址
  loadPreviewUrl()
}

// 加载预览地址
const loadPreviewUrl = async () => {
  if (!chatStore.sessionId) return

  isLoadingPreview.value = true
  try {
    const preview = await getPreviewUrl(chatStore.sessionId)
    // 开发环境直接使用后端端口，避免资源路径问题
    const apiBaseUrl = import.meta.env.VITE_API_BASE_URL
      || `http://${window.location.hostname}:3001/api`
    const backendOrigin = apiBaseUrl.replace(/\/api$/, '')
    previewUrl.value = backendOrigin + preview.urlPath
    console.log('[WorkspacePanel] 预览地址:', previewUrl.value)
  } catch (error) {
    console.warn('[WorkspacePanel] 获取预览地址失败:', error)
    // 静默失败，不影响正常使用
  } finally {
    isLoadingPreview.value = false
  }
}

// 刷新预览
const handleRefreshPreview = () => {
  previewUrl.value = ''
  loadPreviewUrl()
}

// 构建状态
const isBuilding = ref(false)

// 构建项目
const handleBuild = async () => {
  if (!chatStore.sessionId) {
    ElMessage.error('会话未初始化')
    return
  }

  isBuilding.value = true
  try {
    await buildProject(chatStore.sessionId)
    ElMessage.success('构建成功')
    // 构建后刷新预览
    await loadPreviewUrl()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '构建失败')
  } finally {
    isBuilding.value = false
  }
}

// 是否已就绪（已连接、sessionId 已获取、用户已绑定智能体、工作空间已初始化）
const isReady = computed(() =>
  chatStore.isConnected &&
  !!chatStore.sessionId &&
  hasAgent.value &&
  workspaceStore.isReady
)

// 未绑定智能体时显示提示
watch(hasAgent, (bound) => {
  if (!bound && !!localStorage.getItem('power_claw_access_token')) {
    ElMessage.error('当前用户未绑定智能体，请联系管理员配置')
  }
}, { immediate: true })

// 监听工作空间初始化状态，自动加载预览地址
watch(isWorkspaceInited, (inited) => {
  if (inited && chatStore.sessionId) {
    loadPreviewUrl()
  }
})

// 格式化时间
const formatTime = (isoStr: string) => {
  try {
    return new Date(isoStr).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return isoStr
  }
}

// 加载快照列表
const loadSnapshots = async () => {
  if (!chatStore.sessionId) return
  isLoadingSnapshots.value = true
  try {
    snapshots.value = await getSnapshots(chatStore.sessionId)
  } catch (error) {
    console.error('[Workspace] 加载快照失败:', error)
  } finally {
    isLoadingSnapshots.value = false
  }
}

// 加载提交历史
const loadHistory = async () => {
  if (!chatStore.sessionId) return
  isLoadingHistory.value = true
  try {
    commitHistory.value = await getHistory(chatStore.sessionId, 30)
  } catch (error) {
    console.error('[Workspace] 加载历史失败:', error)
  } finally {
    isLoadingHistory.value = false
  }
}

// 打开历史面板时加载数据
const handleToggleHistory = () => {
  isHistoryOpen.value = !isHistoryOpen.value
  if (isHistoryOpen.value) {
    loadHistory()
    loadSnapshots()
  }
}

// 保存快照
const handleSaveSnapshot = async (name: string, desc: string) => {
  if (!isReady.value) {
    ElMessage.warning('请先连接服务器')
    return
  }
  if (!chatStore.sessionId) {
    ElMessage.error('会话未初始化')
    return
  }
  try {
    await createSnapshot(chatStore.sessionId, name, desc || undefined)
    ElMessage.success('快照创建成功')
    isSaveModalOpen.value = false
    // 刷新快照列表
    await loadSnapshots()
    isHistoryOpen.value = true
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '创建快照失败')
  }
}

// 删除快照
const handleDeleteSnapshot = async (name: string) => {
  if (!chatStore.sessionId) return
  try {
    await deleteSnapshot(chatStore.sessionId, name)
    ElMessage.success('快照已删除')
    await loadSnapshots()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '删除快照失败')
  }
}

// 推送快照到远程
const handlePushSnapshot = async (name: string) => {
  if (!chatStore.sessionId) return
  try {
    await pushSnapshot(chatStore.sessionId, name)
    ElMessage.success('快照已推送到远程')
    await loadSnapshots()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '推送快照失败')
  }
}

// 提交并推送
const handleCommit = async (message: string) => {
  if (!isReady.value) {
    ElMessage.warning('请先连接服务器')
    return
  }
  if (!chatStore.sessionId) {
    ElMessage.error('会话未初始化')
    return
  }
  try {
    await commitAndPush(chatStore.sessionId, message)
    ElMessage.success('提交并推送成功')
    await loadHistory()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '提交失败')
  }
}

// 推送本地提交到远程
const handlePush = async () => {
  if (!chatStore.sessionId) {
    ElMessage.error('会话未初始化')
    return
  }
  try {
    await pushCommits(chatStore.sessionId)
    ElMessage.success('推送成功')
    await loadHistory()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '推送失败')
  }
}

// 在新窗口打开预览
const handleOpenInNewWindow = () => {
  if (!previewUrl.value) {
    ElMessage.warning('预览地址暂未就绪')
    return
  }
  window.open(previewUrl.value, '_blank', 'noopener,noreferrer')
}

// 用户下拉菜单命令
const handleUserCommand = (command: string) => {
  if (command === 'logout') {
    logout()
    chatStore.disconnect()
    checkLoginStatus?.()
    router.push('/login')
  }
}

// 就绪后自动加载快照
watch(isReady, (ready) => {
  if (ready) {
    loadSnapshots()
  }
}, { immediate: true })
</script>

<template>
  <div class="workspace">
    <!-- 顶部工具栏 -->
    <header class="workspace__toolbar">
      <!-- 左区：折叠按钮 + 设备视图切换 -->
      <div class="workspace__toolbar-left">
        <el-button
          text
          size="small"
          @click="emit('toggleSidebar')"
          :title="isSidebarOpen ? '收起聊天栏（全屏）' : '展开聊天栏'"
        >
          <el-icon><DArrowLeft v-if="isSidebarOpen" /><DArrowRight v-else /></el-icon>
        </el-button>

        <el-button-group class="workspace__device-switch">
          <el-button
            :type="deviceView === 'desktop' ? 'primary' : 'default'"
            size="small"
            text
            @click="deviceView = 'desktop'"
            title="桌面视图"
          >
            <el-icon><MonitorIcon /></el-icon>
          </el-button>
          <el-button
            :type="deviceView === 'mobile' ? 'primary' : 'default'"
            size="small"
            text
            @click="deviceView = 'mobile'"
            title="移动端视图"
          >
            <el-icon><Iphone /></el-icon>
          </el-button>
        </el-button-group>
      </div>

      <!-- 右区：功能按钮 -->
      <div class="workspace__toolbar-right">
        <el-tooltip
          :disabled="isReady"
          :content="!hasAgent ? '请先联系管理员绑定智能体' : '请先连接服务器'"
          placement="bottom"
        >
          <el-button
            type="primary"
            size="small"
            text
            :disabled="!isReady"
            @click="isSaveModalOpen = true"
            title="保存当前快照"
          >
            <el-icon><FolderChecked /></el-icon>
            <span class="workspace__btn-text">保存快照</span>
          </el-button>
        </el-tooltip>
        <el-tooltip
          :disabled="isReady"
          :content="!hasAgent ? '请先联系管理员绑定智能体' : '请先连接服务器'"
          placement="bottom"
        >
          <el-button
            size="small"
            text
            :disabled="!isReady"
            :type="isHistoryOpen ? 'primary' : 'default'"
            @click="handleToggleHistory"
            title="查看历史版本"
          >
            <el-icon><Clock /></el-icon>
            <span class="workspace__btn-text">历史</span>
          </el-button>
        </el-tooltip>

        <el-divider direction="vertical" />

        <el-button
          size="small"
          text
          @click="handleOpenInNewWindow"
          title="在新浏览器标签页中打开"
        >
          <el-icon><Link /></el-icon>
        </el-button>
        <el-button
          size="small"
          text
          title="全屏"
        >
          <el-icon><FullScreen /></el-icon>
        </el-button>

        <el-divider direction="vertical" />

        <!-- 用户头像下拉 -->
        <el-dropdown trigger="hover" @command="handleUserCommand">
          <div class="workspace__avatar">
            {{ username.slice(0, 2).toUpperCase() }}
          </div>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item disabled>
                <span class="workspace__user-info">
                  {{ username }}
                </span>
              </el-dropdown-item>
              <el-dropdown-item divided command="logout">
                <el-icon><SwitchButton /></el-icon>
                退出登录
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </header>

    <!-- 内容区 -->
    <div class="workspace__content">
      <!-- 未连接提示 -->
      <div v-if="!chatStore.isConnected" class="workspace__connecting">
        <el-icon class="is-loading" :size="48" color="#909399"><Loading /></el-icon>
        <h3>正在连接服务器</h3>
        <p>请稍候，正在建立连接...</p>
      </div>

      <!-- 未绑定智能体提示 -->
      <div v-else-if="!hasAgent" class="workspace__no-agent">
        <el-icon :size="48" color="#f59e0b"><WarningFilled /></el-icon>
        <h3>未绑定智能体</h3>
        <p>当前用户尚未绑定智能体，无法使用快照和历史功能。</p>
        <p>请联系管理员为您配置绑定智能体后再试。</p>
      </div>

      <!-- 工作空间未初始化：显示模板选择器 -->
      <div v-else-if="!isWorkspaceInited && !isCheckingInit" class="workspace__init">
        <TemplateSelector
          :session-id="chatStore.sessionId"
          @initialized="handleInitialized"
        />
      </div>

      <!-- 主工作区：预览 -->
      <div v-else class="workspace__preview">
        <div
          class="workspace__preview-frame"
          :class="{ 'workspace__preview-frame--mobile': deviceView === 'mobile' }"
        >
          <!-- 桌面视图：模拟浏览器地址栏 -->
          <div v-if="deviceView === 'desktop'" class="workspace__address-bar">
            <div class="workspace__url-bar">{{ displayUrl }}</div>
            <div class="workspace__address-actions">
              <el-button
                text
                size="small"
                :icon="Refresh"
                :loading="isLoadingPreview"
                @click="handleRefreshPreview"
                title="刷新预览"
              />
              <el-button
                text
                size="small"
                :icon="SetUp"
                :loading="isBuilding"
                @click="handleBuild"
                title="重新构建"
              />
            </div>
          </div>
          <div class="workspace__preview-body">
            <iframe
              v-if="previewUrl"
              :src="previewUrl"
              class="workspace__iframe"
              title="预览"
              sandbox="allow-scripts allow-forms allow-popups"
            />
            <div v-else-if="isLoadingPreview" class="workspace__preview-empty">
              <el-icon class="is-loading" :size="24"><Loading /></el-icon>
              <span>正在加载预览...</span>
            </div>
            <div v-else class="workspace__preview-empty">
              <span>暂无预览，请等待项目构建完成</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 版本历史抽屉 -->
      <HistoryDrawer
        :is-open="isHistoryOpen"
        :snapshots="snapshots"
        :commit-history="commitHistory"
        :is-loading-snapshots="isLoadingSnapshots"
        :is-loading-history="isLoadingHistory"
        :format-time="formatTime"
        @close="isHistoryOpen = false"
        @refresh="() => { loadSnapshots(); loadHistory() }"
        @delete-snapshot="handleDeleteSnapshot"
        @push-snapshot="handlePushSnapshot"
        @commit="handleCommit"
        @push="handlePush"
      />
    </div>

    <!-- 保存快照 Modal -->
    <SaveSnapshotModal
      :is-open="isSaveModalOpen"
      :snapshots="snapshots"
      @close="isSaveModalOpen = false"
      @save="handleSaveSnapshot"
    />
  </div>
</template>

<style scoped>
.workspace {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background-color: #0d1117;
  position: relative;
}

/* 工具栏 */
.workspace__toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  height: 56px;
  border-bottom: 1px solid #30363d;
  background-color: #161B22;
  z-index: 10;
  flex-shrink: 0;
}

.workspace__toolbar-left,
.workspace__toolbar-right {
  display: flex;
  align-items: center;
  gap: 4px;
}

.workspace__device-switch {
  margin-left: 8px;
}

.workspace__btn-text {
  margin-left: 4px;
}

/* 内容区 */
.workspace__content {
  flex: 1;
  overflow: hidden;
  position: relative;
  display: flex;
}

/* 预览模式 */
.workspace__preview {
  width: 100%;
  height: 100%;
  background-color: #0E1117;
  display: flex;
  align-items: stretch;
  padding: 8px;
  overflow-y: auto;
}

.workspace__preview-frame {
  background: #fff;
  color: #1f2937;
  border-radius: 12px;
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  transition: all 0.3s;
  width: 100%;
  height: 100%;
}

.workspace__preview-frame--mobile {
  width: 375px;
  height: 812px;
  margin: auto;
}

.workspace__address-bar {
  height: 40px;
  background-color: #f3f4f6;
  border-bottom: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  padding: 0 16px;
  flex-shrink: 0;
}

.workspace__url-bar {
  flex: 1;
  text-align: center;
  background: #fff;
  color: #6b7280;
  font-size: 12px;
  padding: 4px 96px;
  border-radius: 6px;
  border: 1px solid #d1d5db;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
}

.workspace__address-actions {
  display: flex;
  gap: 4px;
  margin-left: 8px;
}

.workspace__preview-body {
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.workspace__iframe {
  width: 100%;
  height: 100%;
  border: 0;
}

.workspace__preview-empty {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #6b7280;
  font-size: 14px;
}

/* 用户头像 */
.workspace__avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: linear-gradient(135deg, #2563eb, #7c3aed);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: box-shadow 0.2s;
  user-select: none;
}

.workspace__avatar:hover {
  box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.5);
}

.workspace__user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

/* 未绑定智能体提示 */
.workspace__no-agent {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #8b949e;
}

.workspace__no-agent h3 {
  margin: 8px 0 0;
  font-size: 18px;
  font-weight: 600;
  color: #f59e0b;
}

.workspace__no-agent p {
  margin: 0;
  font-size: 13px;
  color: #8b949e;
}

/* 连接中提示 */
.workspace__connecting {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: #8b949e;
}

.workspace__connecting h3 {
  margin: 8px 0 0;
  font-size: 18px;
  font-weight: 600;
  color: #909399;
}

.workspace__connecting p {
  margin: 0;
  font-size: 13px;
  color: #8b949e;
}

/* 工作空间未初始化 */
.workspace__init {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #0E1117;
}
</style>
