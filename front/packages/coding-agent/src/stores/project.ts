import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  getProject,
  listApplications,
  createApplication,
  deleteApplication,
  deleteProject,
  type Project,
  type Application
} from '../api/codingAgent'

/**
 * 项目详情 store
 * 管理项目详情和应用列表
 */
export const useProjectStore = defineStore('project', () => {
  // 当前项目
  const project = ref<Project | null>(null)
  // 应用列表
  const applications = ref<Application[]>([])
  // 加载状态
  const loading = ref(false)

  /**
   * 加载项目详情
   * @param projectId 项目 ID
   */
  const loadProject = async (projectId: string) => {
    try {
      project.value = await getProject(projectId)
    } catch (error) {
      console.error('[Project] 加载项目详情失败:', error)
      throw error
    }
  }

  /**
   * 加载应用列表
   * @param projectId 项目 ID
   */
  const loadApplications = async (projectId: string) => {
    try {
      applications.value = await listApplications(projectId)
    } catch (error) {
      console.error('[Project] 加载应用列表失败:', error)
    }
  }

  /**
   * 加载项目数据
   * @param projectId 项目 ID
   */
  const loadAll = async (projectId: string) => {
    loading.value = true
    try {
      await Promise.all([loadProject(projectId), loadApplications(projectId)])
    } finally {
      loading.value = false
    }
  }

  /**
   * 创建应用
   * @param projectId 项目 ID
   * @param name 应用名称
   * @param remark 备注
   * @param sessionId 会话 ID
   */
  const addApplication = async (projectId: string, name: string, remark: string, sessionId: string) => {
    const app = await createApplication(projectId, name, remark, sessionId)
    applications.value.unshift(app)
    return app
  }

  /**
   * 删除应用
   * @param projectId 项目 ID
   * @param appId 应用 ID
   */
  const removeApplication = async (projectId: string, appId: string) => {
    await deleteApplication(projectId, appId)
    applications.value = applications.value.filter(a => a.appId !== appId)
  }

  /**
   * 删除项目
   * @param projectId 项目 ID
   */
  const removeProject = async (projectId: string) => {
    await deleteProject(projectId, true)
  }

  /**
   * 重置状态
   */
  const reset = () => {
    project.value = null
    applications.value = []
    loading.value = false
  }

  return {
    project,
    applications,
    loading,
    loadProject,
    loadApplications,
    loadAll,
    addApplication,
    removeApplication,
    removeProject,
    reset
  }
})
