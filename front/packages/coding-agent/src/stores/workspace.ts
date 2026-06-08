import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { useChatStore } from '@xyxandwxx/agent-chat'
import { initSession } from '../api/codingAgent'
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

  // 是否已就绪（已初始化且无错误）
  const isReady = computed(() => isInitialized.value && !initError.value)

  /**
   * 初始化会话
   * 调用后端接口，让后端获取并缓存工作空间目录
   * @param newSessionId 会话 ID
   */
  const initWorkspace = async (newSessionId: string) => {
    const token = localStorage.getItem('power_claw_access_token')
    if (!token) {
      console.error('[Workspace] 未找到认证 token')
      initError.value = '未找到认证 token'
      return
    }

    // 如果是同一个会话且已初始化，跳过
    if (newSessionId === sessionId.value && isInitialized.value) {
      console.log('[Workspace] 会话已初始化，跳过:', newSessionId)
      return
    }

    isInitializing.value = true
    initError.value = null

    try {
      console.log('[Workspace] 正在初始化会话工作空间:', newSessionId)
      await initSession(newSessionId, token)
      sessionId.value = newSessionId
      isInitialized.value = true
      console.log('[Workspace] 会话工作空间初始化成功')
    } catch (error) {
      const message = error instanceof Error ? error.message : '初始化工作空间失败'
      console.error('[Workspace] 初始化失败:', message)
      initError.value = message
      isInitialized.value = false
      ElMessage.error(message)
    } finally {
      isInitializing.value = false
    }
  }

  /**
   * 注册会话变更回调
   * 当会话变更时自动初始化工作空间
   */
  const registerSessionCallback = () => {
    const chatStore = useChatStore()
    chatStore.setOnSessionChanged((newSessionId, type) => {
      console.log(`[Workspace] 会话变更: sessionId=${newSessionId}, type=${type}`)
      initWorkspace(newSessionId)
    })
  }

  /**
   * 重置状态
   */
  const reset = () => {
    sessionId.value = ''
    isInitialized.value = false
    isInitializing.value = false
    initError.value = null
  }

  return {
    // State
    sessionId,
    isInitialized,
    isInitializing,
    initError,
    isReady,

    // Actions
    initWorkspace,
    registerSessionCallback,
    reset
  }
})
