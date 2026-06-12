<script setup lang="ts">
import { onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useDashboardStore } from '../stores/dashboard'
import { createProject, type Application } from '../api/codingAgent'
import { ElMessage } from 'element-plus'
import AppHeader from '../components/AppHeader.vue'
import StatsCard from '../components/StatsCard.vue'
import ActivityList from '../components/ActivityList.vue'
import ProjectCard from '../components/ProjectCard.vue'
import CreateProjectDialog from '../components/CreateProjectDialog.vue'
import { ref } from 'vue'

const router = useRouter()
const dashboardStore = useDashboardStore()

const showCreateDialog = ref(false)

// 格式化 Token 数量
const formatToken = (num: number) => {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
  return num.toString()
}

const totalToken = computed(() => formatToken(dashboardStore.stats?.totalTokenUsage || 0))
const projectCount = computed(() => dashboardStore.stats?.projectCount || 0)
const appCount = computed(() => dashboardStore.stats?.appCount || 0)
const recentActivity = computed(() => dashboardStore.stats?.recentActivity || [])

// 点击项目卡片
const handleProjectClick = (project: { projectId: string }) => {
  router.push(`/projects/${project.projectId}`)
}

// 点击活跃记录
const handleActivityClick = (app: Application) => {
  router.push(`/chat/${app.sessionId}`)
}

// 创建项目
const handleCreateProject = async (name: string, description: string) => {
  try {
    await createProject(name, description)
    ElMessage.success('项目创建成功')
    await dashboardStore.refresh()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '创建项目失败')
  }
}

onMounted(() => {
  dashboardStore.loadAll()
})
</script>

<template>
  <div class="dashboard-page">
    <AppHeader />

    <div class="dashboard-content">
      <!-- 统计卡片 -->
      <div class="dashboard-stats">
        <StatsCard title="Token 总用量" :value="totalToken" icon="Coin" />
        <StatsCard title="项目数" :value="projectCount" icon="Folder" />
        <StatsCard title="应用数" :value="appCount" icon="Monitor" />
      </div>

      <!-- 最近活跃 -->
      <section class="dashboard-section">
        <h2 class="dashboard-section__title">最近活跃</h2>
        <div class="dashboard-section__card">
          <ActivityList :activities="recentActivity" @click="handleActivityClick" />
        </div>
      </section>

      <!-- 我的项目 -->
      <section class="dashboard-section">
        <div class="dashboard-section__header">
          <h2 class="dashboard-section__title">我的项目</h2>
          <el-button type="primary" @click="showCreateDialog = true">
            <el-icon><Plus /></el-icon>
            新建项目
          </el-button>
        </div>
        <div class="dashboard-projects">
          <ProjectCard
            v-for="p in dashboardStore.projects"
            :key="p.projectId"
            :project="p"
            @click="handleProjectClick"
          />
          <div v-if="dashboardStore.projects.length === 0" class="dashboard-projects__empty">
            <p>暂无项目，点击上方按钮创建第一个项目</p>
          </div>
        </div>
      </section>

      <!-- 快捷入口 -->
      <section class="dashboard-section">
        <div class="dashboard-section__header">
          <h2 class="dashboard-section__title">快捷入口</h2>
        </div>
        <div class="dashboard-shortcuts">
          <el-button @click="router.push('/templates')">
            <el-icon><Files /></el-icon>
            模板管理
          </el-button>
        </div>
      </section>
    </div>

    <!-- 创建项目对话框 -->
    <CreateProjectDialog
      v-model:visible="showCreateDialog"
      @confirm="handleCreateProject"
    />
  </div>
</template>

<style scoped>
.dashboard-page {
  min-height: 100vh;
  background-color: #0E1117;
  color: #c9d1d9;
}

.dashboard-content {
  max-width: 1200px;
  margin: 0 auto;
  padding: 32px 24px;
}

.dashboard-stats {
  display: flex;
  gap: 16px;
  margin-bottom: 32px;
  flex-wrap: wrap;
}

.dashboard-section {
  margin-bottom: 32px;
}

.dashboard-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.dashboard-section__title {
  font-size: 18px;
  font-weight: 600;
  color: #e6edf3;
  margin: 0 0 16px 0;
}

.dashboard-section__header .dashboard-section__title {
  margin-bottom: 0;
}

.dashboard-section__card {
  background-color: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
  padding: 16px;
}

.dashboard-projects {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
}

.dashboard-projects__empty {
  grid-column: 1 / -1;
  padding: 48px 24px;
  text-align: center;
  color: #8b949e;
  background-color: #161b22;
  border: 1px dashed #30363d;
  border-radius: 8px;
}

.dashboard-shortcuts {
  display: flex;
  gap: 12px;
}
</style>
