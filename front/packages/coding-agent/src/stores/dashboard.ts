import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getStats, listProjects, type StatsResponse, type Project } from '../api/codingAgent'

/**
 * 仪表盘 store
 * 管理统计数据和项目列表
 */
export const useDashboardStore = defineStore('dashboard', () => {
  // 统计数据
  const stats = ref<StatsResponse | null>(null)
  // 项目列表
  const projects = ref<Project[]>([])
  // 加载状态
  const loading = ref(false)

  /**
   * 加载统计数据
   */
  const loadStats = async () => {
    try {
      stats.value = await getStats()
    } catch (error) {
      console.error('[Dashboard] 加载统计数据失败:', error)
    }
  }

  /**
   * 加载项目列表
   */
  const loadProjects = async () => {
    try {
      projects.value = await listProjects()
    } catch (error) {
      console.error('[Dashboard] 加载项目列表失败:', error)
    }
  }

  /**
   * 加载所有数据
   */
  const loadAll = async () => {
    loading.value = true
    try {
      await Promise.all([loadStats(), loadProjects()])
    } finally {
      loading.value = false
    }
  }

  /**
   * 刷新数据
   */
  const refresh = async () => {
    await loadAll()
  }

  return {
    stats,
    projects,
    loading,
    loadStats,
    loadProjects,
    loadAll,
    refresh
  }
})
