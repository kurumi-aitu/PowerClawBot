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
 * @param workspacePath 工作目录路径
 */
export async function getSnapshots(workspacePath: string): Promise<Snapshot[]> {
  const res: ApiResponse<Snapshot[]> = await api.get('/coding-agent/snapshots', {
    params: { workspacePath }
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取快照列表失败')
}

/**
 * 创建快照
 * @param workspacePath 工作目录路径
 * @param name 快照名称
 * @param message 快照描述
 */
export async function createSnapshot(
  workspacePath: string,
  name: string,
  message?: string
): Promise<void> {
  const res: ApiResponse = await api.post('/coding-agent/snapshots', {
    workspacePath,
    name,
    message
  })
  if (!res.success) {
    throw new Error(res.error || '创建快照失败')
  }
}

/**
 * 删除快照
 * @param workspacePath 工作目录路径
 * @param name 快照名称
 */
export async function deleteSnapshot(workspacePath: string, name: string): Promise<void> {
  const res: ApiResponse = await api.delete(`/coding-agent/snapshots/${encodeURIComponent(name)}`, {
    params: { workspacePath }
  })
  if (!res.success) {
    throw new Error(res.error || '删除快照失败')
  }
}

/**
 * 获取提交历史
 * @param workspacePath 工作目录路径
 * @param limit 返回条数
 */
export async function getHistory(workspacePath: string, limit = 50): Promise<CommitHistory[]> {
  const res: ApiResponse<CommitHistory[]> = await api.get('/coding-agent/history', {
    params: { workspacePath, limit }
  })
  if (res.success && res.data) {
    return res.data
  }
  throw new Error(res.error || '获取提交历史失败')
}

/**
 * 提交并推送
 * @param workspacePath 工作目录路径
 * @param message 提交说明
 */
export async function commitAndPush(workspacePath: string, message: string): Promise<void> {
  const res: ApiResponse = await api.post('/coding-agent/history', {
    workspacePath,
    message
  })
  if (!res.success) {
    throw new Error(res.error || '提交并推送失败')
  }
}
