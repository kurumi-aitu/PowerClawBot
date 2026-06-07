import { defineStore } from 'pinia'
import { ref } from 'vue'
import axios from 'axios'
import { ElMessage } from 'element-plus'

// 快照信息类型（对应后端 Snapshot）
export interface Snapshot {
  name: string
  message: string
  createdAt: string
  commitHash: string
}

// 提交历史类型（对应后端 CommitHistory）
export interface CommitHistory {
  hash: string
  message: string
  author: string
  createdAt: string
}

// coding_agent_gateway API 基础地址
const CODING_AGENT_API = import.meta.env.VITE_CODING_AGENT_API_URL || 'http://localhost:3001/api'

export const useSnapshotStore = defineStore('snapshot', () => {
  // 快照列表
  const snapshots = ref<Snapshot[]>([])
  // 提交历史
  const history = ref<CommitHistory[]>([])
  // 加载状态
  const loading = ref(false)

  /**
   * 获取快照列表
   * @param workspacePath 工作目录路径
   */
  async function fetchSnapshots(workspacePath: string) {
    loading.value = true
    try {
      const res = await axios.get(`${CODING_AGENT_API}/coding-agent/snapshots`, {
        params: { workspacePath }
      })
      if (res.data.success) {
        snapshots.value = res.data.data || []
      } else {
        ElMessage.error(res.data.error || '获取快照列表失败')
      }
    } catch (err: any) {
      ElMessage.error(err.message || '获取快照列表失败')
    } finally {
      loading.value = false
    }
  }

  /**
   * 创建快照
   * @param workspacePath 工作目录路径
   * @param name 快照名称
   * @param message 快照描述
   */
  async function createSnapshot(workspacePath: string, name: string, message: string) {
    try {
      const res = await axios.post(`${CODING_AGENT_API}/coding-agent/snapshots`, {
        workspacePath,
        name,
        message
      })
      if (res.data.success) {
        ElMessage.success('快照创建成功')
        // 刷新列表
        await fetchSnapshots(workspacePath)
        return true
      } else {
        ElMessage.error(res.data.error || '创建快照失败')
        return false
      }
    } catch (err: any) {
      ElMessage.error(err.message || '创建快照失败')
      return false
    }
  }

  /**
   * 删除快照
   * @param workspacePath 工作目录路径
   * @param name 快照名称
   */
  async function deleteSnapshot(workspacePath: string, name: string) {
    try {
      const res = await axios.delete(`${CODING_AGENT_API}/coding-agent/snapshots/${encodeURIComponent(name)}`, {
        params: { workspacePath }
      })
      if (res.data.success) {
        ElMessage.success('快照已删除')
        // 刷新列表
        await fetchSnapshots(workspacePath)
        return true
      } else {
        ElMessage.error(res.data.error || '删除快照失败')
        return false
      }
    } catch (err: any) {
      ElMessage.error(err.message || '删除快照失败')
      return false
    }
  }

  /**
   * 获取提交历史
   * @param workspacePath 工作目录路径
   * @param limit 条数限制
   */
  async function fetchHistory(workspacePath: string, limit = 50) {
    loading.value = true
    try {
      const res = await axios.get(`${CODING_AGENT_API}/coding-agent/history`, {
        params: { workspacePath, limit }
      })
      if (res.data.success) {
        history.value = res.data.data || []
      } else {
        ElMessage.error(res.data.error || '获取提交历史失败')
      }
    } catch (err: any) {
      ElMessage.error(err.message || '获取提交历史失败')
    } finally {
      loading.value = false
    }
  }

  /**
   * 提交当前更改并推送
   * @param workspacePath 工作目录路径
   * @param message 提交消息
   */
  async function commitAll(workspacePath: string, message: string) {
    try {
      const res = await axios.post(`${CODING_AGENT_API}/coding-agent/history`, {
        workspacePath,
        message
      })
      if (res.data.success) {
        ElMessage.success('提交并推送成功')
        return true
      } else {
        ElMessage.error(res.data.error || '提交失败')
        return false
      }
    } catch (err: any) {
      ElMessage.error(err.message || '提交失败')
      return false
    }
  }

  return {
    snapshots,
    history,
    loading,
    fetchSnapshots,
    createSnapshot,
    deleteSnapshot,
    fetchHistory,
    commitAll
  }
})
