import axios from 'axios'
import { setAccessToken, setRefreshToken, clearAccessToken, clearRefreshToken } from '@xyxandwxx/agent-chat'

// 登录请求类型
export interface LoginRequest {
  username: string
  password: string
}

// 登录响应类型
export interface LoginResponse {
  accessToken: string
  refreshToken: string
  expiresIn: number
  user: {
    id: string
    username: string
    role: string
  }
}

// 快照信息类型
export interface Snapshot {
  name: string
  message: string
  createdAt: string
  commitHash: string
  isPushed: boolean
}

// 提交历史类型
export interface CommitHistory {
  hash: string
  fullHash: string
  message: string
  author: string
  createdAt: string
  isPushed: boolean
}

// 会话初始化响应类型
export interface InitSessionResponse {
  workspaceDir: string
}

// 模板信息类型
export interface TemplateInfo {
  templateId: string
  name: string
  description: string
  fileName: string
  size: number
  uploadedAt: string
}

// 初始化步骤类型
export interface InitStep {
  step: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  message?: string
  error?: string
  timestamp: string
}

// 初始化任务状态类型
export interface InitStatus {
  taskId: string
  sessionId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  error?: string
  steps?: InitStep[]
  createdAt: string
  completedAt?: string
}

// 工作空间初始化状态类型
export interface WorkspaceInitStatus {
  isInited: boolean
  hasRunningTask: boolean
  runningTask?: InitStatus
}

// 初始化步骤事件类型（SSE）
export interface InitStepEvent {
  step: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  message?: string
  error?: string
  timestamp: string
}

// 通用响应类型
interface ApiResponse<T = unknown> {
  success: boolean
  data?: T
  message?: string
  error?: string
}

// 获取 axios 实例（与 agent-chat 共享 token 拦截器）
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL
    || (import.meta.env.DEV
      ? `http://${window.location.hostname}:3001/api`
      : `${window.location.origin}/api`),
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' }
})

// 请求拦截器：自动附加 token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('power_claw_access_token')
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// 响应拦截器
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.error || error.message || '请求失败'
    console.error('[CodingAgent API]', message)
    return Promise.reject(new Error(message))
  }
)

/**
 * 用户登录（转发到 gateway）
 * @param data 登录信息
 */
export async function login(data: LoginRequest): Promise<LoginResponse> {
  const res: ApiResponse<LoginResponse> = await api.post('/coding-agent/auth/login', data)
  if (res.success && res.data) {
    // 保存 token 到 localStorage
    localStorage.setItem('power_claw_access_token', res.data.accessToken)
    localStorage.setItem('power_claw_refresh_token', res.data.refreshToken)
    // 同步 token 到 agent-chat 配置
    setAccessToken(res.data.accessToken)
    setRefreshToken(res.data.refreshToken)
    // 保存用户信息
    if (res.data.user) {
      localStorage.setItem('power_claw_user_info', JSON.stringify(res.data.user))
    }
    return res.data
  }
  throw new Error(res.error || '登录失败')
}

/**
 * 用户登出
 */
export function logout(): void {
  localStorage.removeItem('power_claw_access_token')
  localStorage.removeItem('power_claw_refresh_token')
  localStorage.removeItem('power_claw_user_info')
  // 清除 agent-chat 配置中的 token
  clearAccessToken()
  clearRefreshToken()
}

/**
 * 获取快照列表
 * @param sessionId 会话 ID
 */
export async function getSnapshots(sessionId: string): Promise<Snapshot[]> {
  const res: ApiResponse<Snapshot[]> = await api.get('/coding-agent/snapshots', {
    params: { sessionId }
  })
  if (res.success) {
    return res.data || []
  }
  throw new Error(res.error || '获取快照列表失败')
}

/**
 * 创建快照
 * @param sessionId 会话 ID
 * @param name 快照名称
 * @param message 快照描述
 */
export async function createSnapshot(
  sessionId: string,
  name: string,
  message?: string
): Promise<void> {
  const res: ApiResponse = await api.post('/coding-agent/snapshots', {
    sessionId,
    name,
    message
  })
  if (!res.success) {
    throw new Error(res.error || '创建快照失败')
  }
}

/**
 * 删除快照
 * @param sessionId 会话 ID
 * @param name 快照名称
 */
export async function deleteSnapshot(sessionId: string, name: string): Promise<void> {
  const res: ApiResponse = await api.delete(`/coding-agent/snapshots/${encodeURIComponent(name)}`, {
    params: { sessionId }
  })
  if (!res.success) {
    throw new Error(res.error || '删除快照失败')
  }
}

/**
 * 推送快照到远程
 * @param sessionId 会话 ID
 * @param name 快照名称
 */
export async function pushSnapshot(sessionId: string, name: string): Promise<void> {
  const res: ApiResponse = await api.post(`/coding-agent/snapshots/${encodeURIComponent(name)}/push`, { sessionId })
  if (!res.success) {
    throw new Error(res.error || '推送快照失败')
  }
}

/**
 * 获取提交历史
 * @param sessionId 会话 ID
 * @param limit 返回条数
 */
export async function getHistory(sessionId: string, limit = 50): Promise<CommitHistory[]> {
  const res: ApiResponse<CommitHistory[]> = await api.get('/coding-agent/history', {
    params: { sessionId, limit }
  })
  if (res.success) {
    return res.data || []
  }
  throw new Error(res.error || '获取提交历史失败')
}

/**
 * 提交并推送
 * @param sessionId 会话 ID
 * @param message 提交说明
 */
export async function commitAndPush(sessionId: string, message: string): Promise<void> {
  const res: ApiResponse = await api.post('/coding-agent/history', {
    sessionId,
    message
  })
  if (!res.success) {
    throw new Error(res.error || '提交并推送失败')
  }
}

/**
 * 推送本地提交到远程
 * @param sessionId 会话 ID
 */
export async function pushCommits(sessionId: string): Promise<void> {
  const res: ApiResponse = await api.post('/coding-agent/history/push', {
    sessionId
  })
  if (!res.success) {
    throw new Error(res.error || '推送失败')
  }
}

/**
 * 初始化会话，获取工作空间信息
 * @param sessionId 会话 ID
 * @param token 认证 token
 */
export async function initSession(sessionId: string, token: string): Promise<InitSessionResponse> {
  const res: ApiResponse<InitSessionResponse> = await api.post('/coding-agent/session/init', {
    sessionId,
    token
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '初始化会话失败')
}

// ==================== 模板管理 ====================

/**
 * 上传模板文件（通过 token 自动识别用户）
 * @param file 模板文件
 * @param remark 备注
 */
export async function uploadTemplate(file: File, remark?: string): Promise<void> {
  const formData = new FormData()
  formData.append('file', file)
  if (remark) {
    formData.append('remark', remark)
  }

  const res: ApiResponse = await api.post('/coding-agent/template/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
  if (!res.success) {
    throw new Error(res.error || '上传模板失败')
  }
}

/**
 * 获取用户模板列表（通过 token 自动识别用户）
 */
export async function listTemplates(): Promise<TemplateInfo[]> {
  const res: ApiResponse<TemplateInfo[]> = await api.get('/coding-agent/templates')
  if (res.success) {
    return res.data || []
  }
  throw new Error(res.error || '获取模板列表失败')
}

/**
 * 删除用户模板
 * @param templateId 模板 ID
 */
export async function deleteTemplate(templateId: string): Promise<void> {
  const res: ApiResponse = await api.delete(`/coding-agent/templates/${encodeURIComponent(templateId)}`)
  if (!res.success) {
    throw new Error(res.error || '删除模板失败')
  }
}

/**
 * 检查工作空间初始化状态
 * @param sessionId 会话 ID
 */
export async function getWorkspaceInitStatus(sessionId: string): Promise<WorkspaceInitStatus> {
  const res: ApiResponse<WorkspaceInitStatus> = await api.get('/coding-agent/workspace/init-status', {
    params: { sessionId }
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取初始化状态失败')
}

/**
 * 启动工作空间初始化任务（通过 token 自动识别用户）
 * @param sessionId 会话 ID
 */
export async function startWorkspaceInit(sessionId: string): Promise<{ taskId: string }> {
  const res: ApiResponse<{ taskId: string }> = await api.post('/coding-agent/workspace/init', {
    sessionId
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '启动初始化任务失败')
}

/**
 * 获取初始化任务状态
 * @param sessionId 会话 ID
 */
export async function getInitTaskStatus(sessionId: string): Promise<InitStatus | null> {
  const res: ApiResponse<InitStatus> = await api.get('/coding-agent/workspace/init-task', {
    params: { sessionId }
  })
  if (res.success) {
    return res.data || null
  }
  throw new Error(res.error || '获取任务状态失败')
}

/**
 * 通过 SSE 启动工作空间初始化（流式接收步骤进度）
 * @param sessionId 会话 ID
 * @param onStep 收到步骤事件时的回调
 * @param onDone 初始化完成时的回调
 * @param onError 出错时的回调
 * @returns AbortController 实例，调用方可通过 abort() 取消
 */
export function initWorkspaceSSE(
  sessionId: string,
  onStep: (event: InitStepEvent) => void,
  onDone: (event: InitStepEvent) => void,
  onError: (error: string) => void
): AbortController {
  const token = localStorage.getItem('power_claw_access_token') || ''
  const controller = new AbortController()

  const url = `${api.defaults.baseURL}/coding-agent/workspace/init-sse`

  fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ sessionId }),
    signal: controller.signal
  }).then(async (response) => {
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      onError(errorData.error || `请求失败: ${response.status}`)
      return
    }

    const reader = response.body?.getReader()
    if (!reader) {
      onError('无法读取响应流')
      return
    }

    const decoder = new TextDecoder()
    let buffer = ''

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''

        let eventType = ''
        for (const line of lines) {
          if (line.startsWith('event: ')) {
            eventType = line.substring(7).trim()
          } else if (line.startsWith('data: ')) {
            const data = line.substring(6)
            try {
              const parsed: InitStepEvent = JSON.parse(data)
              if (eventType === 'step') {
                onStep(parsed)
              } else if (eventType === 'done') {
                onDone(parsed)
              } else if (eventType === 'error') {
                onError(parsed.error || '初始化失败')
              }
            } catch {
              console.error('[SSE] 解析数据失败:', data)
            }
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        onError(err instanceof Error ? err.message : '读取响应流失效')
      }
    }
  }).catch((err) => {
    if (!controller.signal.aborted) {
      onError(err instanceof Error ? err.message : '请求失败')
    }
  })

  return controller
}

// ==================== 用户管理 ====================

// 用户信息类型
export interface UserInfo {
  userId: string
  username: string
  role: string
  lastActiveAt: string
}

/**
 * 获取当前用户信息
 */
export async function getUserInfo(): Promise<UserInfo> {
  const res: ApiResponse<UserInfo> = await api.get('/coding-agent/users/me')
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取用户信息失败')
}

// ==================== 项目管理 ====================

// 项目信息类型
export interface Project {
  projectId: string
  userId: string
  name: string
  description: string
  createdAt: string
  updatedAt: string
}

// 应用信息类型
export interface Application {
  appId: string
  projectId: string
  userId: string
  name: string
  remark: string
  sessionId: string
  previewUrl: string
  tokenUsage: number
  createdAt: string
  updatedAt: string
}

// 统计响应类型
export interface StatsResponse {
  totalTokenUsage: number
  recentActivity: Application[]
  projectCount: number
  appCount: number
}

/**
 * 获取用户项目列表
 */
export async function listProjects(): Promise<Project[]> {
  const res: ApiResponse<Project[]> = await api.get('/coding-agent/projects')
  if (res.success) {
    return res.data || []
  }
  throw new Error(res.error || '获取项目列表失败')
}

/**
 * 创建项目
 * @param name 项目名称
 * @param description 项目描述
 */
export async function createProject(name: string, description?: string): Promise<Project> {
  const res: ApiResponse<Project> = await api.post('/coding-agent/projects', {
    name,
    description: description || ''
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '创建项目失败')
}

/**
 * 获取项目详情
 * @param projectId 项目 ID
 */
export async function getProject(projectId: string): Promise<Project> {
  const res: ApiResponse<Project> = await api.get(`/coding-agent/projects/${projectId}`)
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取项目详情失败')
}

/**
 * 更新项目
 * @param projectId 项目 ID
 * @param name 项目名称
 * @param description 项目描述
 */
export async function updateProject(projectId: string, name?: string, description?: string): Promise<Project> {
  const res: ApiResponse<Project> = await api.put(`/coding-agent/projects/${projectId}`, {
    name,
    description
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '更新项目失败')
}

/**
 * 删除项目
 * @param projectId 项目 ID
 * @param force 是否级联删除
 */
export async function deleteProject(projectId: string, force = false): Promise<void> {
  const res: ApiResponse = await api.delete(`/coding-agent/projects/${projectId}`, {
    params: { force: force ? 'true' : 'false' }
  })
  if (!res.success) {
    throw new Error(res.error || '删除项目失败')
  }
}

/**
 * 获取项目下的应用列表
 * @param projectId 项目 ID
 */
export async function listApplications(projectId: string): Promise<Application[]> {
  const res: ApiResponse<Application[]> = await api.get(`/coding-agent/projects/${projectId}/apps`)
  if (res.success) {
    return res.data || []
  }
  throw new Error(res.error || '获取应用列表失败')
}

/**
 * 创建应用
 * @param projectId 项目 ID
 * @param name 应用名称
 * @param remark 备注
 */
export async function createApplication(projectId: string, name: string, remark: string): Promise<Application> {
  const res: ApiResponse<Application> = await api.post(`/coding-agent/projects/${projectId}/apps`, {
    name,
    remark
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '创建应用失败')
}

/**
 * 删除应用
 * @param projectId 项目 ID
 * @param appId 应用 ID
 */
export async function deleteApplication(projectId: string, appId: string): Promise<void> {
  const res: ApiResponse = await api.delete(`/coding-agent/projects/${projectId}/apps/${appId}`)
  if (!res.success) {
    throw new Error(res.error || '删除应用失败')
  }
}

/**
 * 更新 Token 用量
 * @param projectId 项目 ID
 * @param appId 应用 ID
 * @param tokenUsage Token 使用量
 */
export async function updateTokenUsage(projectId: string, appId: string, tokenUsage: number): Promise<void> {
  const res: ApiResponse = await api.patch(`/coding-agent/projects/${projectId}/apps/${appId}/token-usage`, {
    tokenUsage
  })
  if (!res.success) {
    throw new Error(res.error || '更新 Token 用量失败')
  }
}

/**
 * 获取当前用户统计数据
 */
export async function getStats(): Promise<StatsResponse> {
  const res: ApiResponse<StatsResponse> = await api.get('/coding-agent/users/me/stats')
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取统计数据失败')
}

// ==================== 预览管理 ====================

// 预览信息类型
export interface PreviewInfo {
  previewId: string
  urlPath: string
  workspacePath: string
  distPath: string
}

/**
 * 获取预览地址
 * @param sessionId 会话 ID
 */
export async function getPreviewUrl(sessionId: string): Promise<PreviewInfo> {
  const res: ApiResponse<PreviewInfo> = await api.get('/coding-agent/preview', {
    params: { sessionId }
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取预览地址失败')
}

/**
 * 删除预览
 * @param sessionId 会话 ID
 */
export async function deletePreview(sessionId: string): Promise<void> {
  const res: ApiResponse = await api.delete('/coding-agent/preview', {
    params: { sessionId }
  })
  if (!res.success) {
    throw new Error(res.error || '删除预览失败')
  }
}

/**
 * 构建项目
 * @param sessionId 会话 ID
 * @param packageManager 包管理器（可选）
 */
export async function buildProject(sessionId: string, packageManager?: string): Promise<void> {
  const res: ApiResponse = await api.post('/coding-agent/build', {
    sessionId,
    packageManager
  })
  if (!res.success) {
    throw new Error(res.error || '构建失败')
  }
}
