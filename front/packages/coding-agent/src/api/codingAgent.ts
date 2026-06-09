import axios from 'axios'

// 快照信息类型
export interface Snapshot {
  name: string
  message: string
  createdAt: string
  commitHash: string
}

// 提交历史类型
export interface CommitHistory {
  hash: string
  message: string
  author: string
  createdAt: string
}

// 会话初始化响应类型
export interface InitSessionResponse {
  workspaceDir: string
}

// 模板信息类型
export interface TemplateInfo {
  fileName: string
  remark?: string
  size: number
  uploadedAt: string
}

// 初始化任务状态类型
export interface InitStatus {
  taskId: string
  sessionId: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  error?: string
  createdAt: string
  completedAt?: string
}

// 工作空间初始化状态类型
export interface WorkspaceInitStatus {
  isInited: boolean
  hasRunningTask: boolean
  runningTask?: InitStatus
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
 * 获取快照列表
 * @param sessionId 会话 ID
 */
export async function getSnapshots(sessionId: string): Promise<Snapshot[]> {
  const res: ApiResponse<Snapshot[]> = await api.get('/coding-agent/snapshots', {
    params: { sessionId }
  })
  if (res.success && res.data) {
    return res.data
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
 * 获取提交历史
 * @param sessionId 会话 ID
 * @param limit 返回条数
 */
export async function getHistory(sessionId: string, limit = 50): Promise<CommitHistory[]> {
  const res: ApiResponse<CommitHistory[]> = await api.get('/coding-agent/history', {
    params: { sessionId, limit }
  })
  if (res.success && res.data) {
    return res.data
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
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取模板列表失败')
}

/**
 * 删除用户模板（通过 token 自动识别用户）
 * @param fileName 模板文件名
 */
export async function deleteTemplate(fileName: string): Promise<void> {
  const res: ApiResponse = await api.delete('/coding-agent/template', {
    params: { fileName }
  })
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
 * 启动工作空间初始化任务
 * @param sessionId 会话 ID
 * @param userId 用户 ID
 */
export async function startWorkspaceInit(sessionId: string, userId: string): Promise<{ taskId: string }> {
  const res: ApiResponse<{ taskId: string }> = await api.post('/coding-agent/workspace/init', {
    sessionId,
    userId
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

// ==================== 用户管理 ====================

// 用户信息类型
export interface UserInfo {
  userId: string
  username?: string
  templateName?: string
  lastActiveAt: string
  createdAt: string
}

/**
 * 获取用户信息
 * @param userId 用户 ID
 */
export async function getUserInfo(userId: string): Promise<UserInfo> {
  const res: ApiResponse<UserInfo> = await api.get('/coding-agent/user', {
    params: { userId }
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取用户信息失败')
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
