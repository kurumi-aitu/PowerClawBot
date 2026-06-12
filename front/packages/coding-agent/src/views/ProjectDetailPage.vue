<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useProjectStore } from '../stores/project'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppHeader from '../components/AppHeader.vue'
import ApplicationCard from '../components/ApplicationCard.vue'
import CreateApplicationDialog from '../components/CreateApplicationDialog.vue'
import type { Application } from '../api/codingAgent'

const router = useRouter()
const route = useRoute()
const projectStore = useProjectStore()

const showCreateDialog = ref(false)

const projectId = computed(() => route.params.projectId as string)

// 进入应用（跳转到对话页面）
const handleEnterApp = (app: Application) => {
  router.push(`/chat/${app.sessionId}`)
}

// 删除应用
const handleDeleteApp = async (app: Application) => {
  try {
    await ElMessageBox.confirm(
      `确定删除应用 "${app.name}"？此操作不可恢复。`,
      '删除确认',
      { type: 'warning' }
    )
    await projectStore.removeApplication(projectId.value, app.appId)
    ElMessage.success('应用已删除')
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(error instanceof Error ? error.message : '删除应用失败')
    }
  }
}

// 创建应用
const handleCreateApp = async (name: string, remark: string) => {
  try {
    // 生成一个 sessionId
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`

    await projectStore.addApplication(projectId.value, name, remark, sessionId)
    ElMessage.success('应用创建成功')
    showCreateDialog.value = false
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '创建应用失败')
  }
}

// 删除项目
const handleDeleteProject = async () => {
  const appCount = projectStore.applications.length
  const message = appCount > 0
    ? `确定删除项目 "${projectStore.project?.name}"？该项目下有 ${appCount} 个应用，删除项目将同时删除所有应用。是否继续？`
    : `确定删除项目 "${projectStore.project?.name}"？`

  try {
    await ElMessageBox.confirm(message, '删除项目确认', { type: 'warning' })
    await projectStore.removeProject(projectId.value)
    ElMessage.success('项目已删除')
    router.push('/dashboard')
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(error instanceof Error ? error.message : '删除项目失败')
    }
  }
}

// 返回仪表盘
const goBack = () => router.push('/dashboard')

onMounted(() => {
  if (projectId.value) {
    projectStore.loadAll(projectId.value)
  }
})
</script>

<template>
  <div class="project-detail-page">
    <AppHeader />

    <div class="project-detail-content">
      <!-- 项目头部信息 -->
      <div class="project-header">
        <div class="project-header__left">
          <el-button text @click="goBack">
            <el-icon><ArrowLeft /></el-icon>
            返回
          </el-button>
          <div class="project-header__info">
            <h1 class="project-header__name">{{ projectStore.project?.name || '加载中...' }}</h1>
            <p class="project-header__desc">{{ projectStore.project?.description || '暂无描述' }}</p>
          </div>
        </div>
        <div class="project-header__actions">
          <el-button type="danger" plain @click="handleDeleteProject">
            <el-icon><Delete /></el-icon>
            删除项目
          </el-button>
        </div>
      </div>

      <!-- 应用列表 -->
      <section class="project-section">
        <div class="project-section__header">
          <h2 class="project-section__title">应用列表</h2>
          <el-button type="primary" @click="showCreateDialog = true">
            <el-icon><Plus /></el-icon>
            新建应用
          </el-button>
        </div>
        <div class="project-apps">
          <ApplicationCard
            v-for="app in projectStore.applications"
            :key="app.appId"
            :app="app"
            @enter="handleEnterApp"
            @delete="handleDeleteApp"
          />
          <div v-if="projectStore.applications.length === 0" class="project-apps__empty">
            <p>暂无应用，点击上方按钮创建第一个应用</p>
          </div>
        </div>
      </section>
    </div>

    <!-- 创建应用对话框 -->
    <CreateApplicationDialog
      v-model:visible="showCreateDialog"
      @confirm="handleCreateApp"
    />
  </div>
</template>

<style scoped>
.project-detail-page {
  min-height: 100vh;
  background-color: #0E1117;
  color: #c9d1d9;
}

.project-detail-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 32px 24px;
}

.project-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 32px;
  padding-bottom: 24px;
  border-bottom: 1px solid #30363d;
}

.project-header__left {
  display: flex;
  align-items: flex-start;
  gap: 16px;
}

.project-header__info {
  flex: 1;
}

.project-header__name {
  font-size: 24px;
  font-weight: 700;
  color: #e6edf3;
  margin: 0 0 8px 0;
}

.project-header__desc {
  font-size: 14px;
  color: #8b949e;
  margin: 0;
}

.project-section {
  margin-bottom: 32px;
}

.project-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.project-section__title {
  font-size: 18px;
  font-weight: 600;
  color: #e6edf3;
  margin: 0;
}

.project-apps {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}

.project-apps__empty {
  grid-column: 1 / -1;
  padding: 48px 24px;
  text-align: center;
  color: #8b949e;
  background-color: #161b22;
  border: 1px dashed #30363d;
  border-radius: 8px;
}
</style>
