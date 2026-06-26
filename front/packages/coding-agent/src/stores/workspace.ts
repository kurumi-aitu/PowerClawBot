import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useUserStore } from '@xyxandwxx/agent-chat'
import { initSession, getWorkspaceInitStatus } from '../api/codingAgent'
import { ElMessage } from 'element-plus'

/**
 * 工作空间 store
 * 管理会话的工作空间初始化状态
 * 注意：完整路径只在后端使用，前端只关心是否已就绪
 */
export const useWorkspaceStore = defineStore('workspace', () => {
  // 当前会话 ID
  const sessionId = ref<string>('')

  // 是否已初始化（后端已缓存工作空间路径）
  const isInitialized = ref(false)

  // 是否正在初始化
  const isInitializing = ref(false)

  // 初始化错误
  const initError = ref<string | null>(null)

  // 工作空间是否已完成模板初始化（.inited 文件存在）
  const isWorkspaceInited = ref(false)

  // 是否正在检查初始化状态
  const isCheckingInit = ref(false)

  // 是否已就绪（已初始化、模板已初始化、无错误）
  const isReady = computed(() => isInitialized.value && isWorkspaceInited.value && !initError.value)

  /**
   * 初始化会话
   * 调用后端接口，让后端获取并缓存工作空间目录
   * @param newSessionId 会话 ID
   */
  // 防止并发初始化的 Promise 缓存
  let initPromise: Promise<void> | null = null

  const initWorkspace = async (newSessionId: string) => {
    // 如果是同一个会话且已初始化，跳过
    if (newSessionId === sessionId.value && isInitialized.value) {
      console.log('[Workspace] 会话已初始化，跳过:', newSessionId)
      return
    }

    // 如果正在初始化同一个会话，等待现有 Promise 完成
    if (isInitializing.value && newSessionId === sessionId.value) {
      console.log('[Workspace] 正在初始化中，等待完成:', newSessionId)
      if (initPromise) await initPromise
      return
    }

    const userStore = useUserStore()
    const token = userStore.token
    if (!token) {
      console.error('[Workspace] 未找到认证 token')
      initError.value = '未找到认证 token'
      return
    }

    isInitializing.value = true
    initError.value = null

    initPromise = (async () => {
      try {
        console.log('[Workspace] 正在初始化会话工作空间:', newSessionId)
        await initSession(newSessionId, token)
        sessionId.value = newSessionId
        isInitialized.value = true
        console.log('[Workspace] 会话工作空间初始化成功')

        // 检查工作空间模板初始化状态
        await checkWorkspaceInitStatus(newSessionId)
      } catch (error) {
        const message = error instanceof Error ? error.message : '初始化工作空间失败'
        console.error('[Workspace] 初始化失败:', message)
        initError.value = message
        isInitialized.value = false
        ElMessage.error(message)
      } finally {
        isInitializing.value = false
        initPromise = null
      }
    })()

    await initPromise
  }

  /**
   * 检查工作空间模板初始化状态
   * @param sid 会话 ID
   */
  const checkWorkspaceInitStatus = async (sid: string) => {
    console.log('[Workspace] checkWorkspaceInitStatus 开始, sid:', sid)
    if (!sid) {
      console.warn('[Workspace] sid 为空，跳过检查')
      return
    }

    isCheckingInit.value = true
    try {
      const status = await getWorkspaceInitStatus(sid)
      console.log('[Workspace] 初始化状态:', status)
      isWorkspaceInited.value = status.isInited
    } catch (error) {
      console.error('[Workspace] 检查初始化状态失败:', error)
      isWorkspaceInited.value = false
    } finally {
      console.log('[Workspace] checkWorkspaceInitStatus 完成, isCheckingInit 设为 false')
      isCheckingInit.value = false
    }
  }

  /**
   * 设置工作空间已初始化
   * 由 TemplateSelector 组件在初始化完成时调用
   */
  const setWorkspaceInited = () => {
    isWorkspaceInited.value = true
  }

  /**
   * 重置状态
   */
  const reset = () => {
    sessionId.value = ''
    isInitialized.value = false
    isInitializing.value = false
    initError.value = null
    isWorkspaceInited.value = false
    isCheckingInit.value = false
  }

  return {
    // State
    sessionId,
    isInitialized,
    isInitializing,
    initError,
    isWorkspaceInited,
    isCheckingInit,
    isReady,

    // Actions
    initWorkspace,
    checkWorkspaceInitStatus,
    setWorkspaceInited,
    reset
  }
})
