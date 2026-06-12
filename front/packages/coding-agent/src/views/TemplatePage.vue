<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { listTemplates, uploadTemplate, deleteTemplate, type TemplateInfo } from '../api/codingAgent'
import { ElMessage, ElMessageBox } from 'element-plus'
import AppHeader from '../components/AppHeader.vue'

const router = useRouter()

const templates = ref<TemplateInfo[]>([])
const loading = ref(false)
const uploading = ref(false)

// 加载模板列表
const loadTemplates = async () => {
  loading.value = true
  try {
    templates.value = await listTemplates()
  } catch (error) {
    console.error('[Templates] 加载模板列表失败:', error)
  } finally {
    loading.value = false
  }
}

// 上传模板
const handleUpload = async (file: File) => {
  uploading.value = true
  try {
    await uploadTemplate(file)
    ElMessage.success('模板上传成功')
    await loadTemplates()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '上传模板失败')
  } finally {
    uploading.value = false
  }
}

// 删除模板
const handleDelete = async (template: TemplateInfo) => {
  try {
    await ElMessageBox.confirm(
      `确定删除模板 "${template.fileName}"？`,
      '删除确认',
      { type: 'warning' }
    )
    await deleteTemplate(template.fileName)
    ElMessage.success('模板已删除')
    await loadTemplates()
  } catch (error) {
    if (error !== 'cancel') {
      ElMessage.error(error instanceof Error ? error.message : '删除模板失败')
    }
  }
}

// 文件选择
const onFileChange = (event: Event) => {
  const input = event.target as HTMLInputElement
  if (input.files && input.files[0]) {
    handleUpload(input.files[0])
    input.value = ''
  }
}

// 格式化文件大小
const formatSize = (bytes: number) => {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return bytes + ' B'
}

// 格式化日期
const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString('zh-CN')
}

// 返回仪表盘
const goBack = () => router.push('/dashboard')

onMounted(() => {
  loadTemplates()
})
</script>

<template>
  <div class="template-page">
    <AppHeader />

    <div class="template-content">
      <div class="template-header">
        <el-button text @click="goBack">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
        <h1 class="template-header__title">模板管理</h1>
      </div>

      <!-- 上传按钮 -->
      <div class="template-actions">
        <label class="template-upload-btn">
          <input
            type="file"
            accept=".zip,.rar"
            style="display: none"
            @change="onFileChange"
          />
          <el-button type="primary" :loading="uploading">
            <el-icon><Upload /></el-icon>
            上传模板
          </el-button>
        </label>
      </div>

      <!-- 模板列表 -->
      <div class="template-list" v-loading="loading">
        <div
          v-for="template in templates"
          :key="template.fileName"
          class="template-card"
        >
          <div class="template-card__icon">
            <el-icon :size="32"><Files /></el-icon>
          </div>
          <div class="template-card__info">
            <h3 class="template-card__name">{{ template.fileName }}</h3>
            <p class="template-card__meta">
              {{ formatSize(template.size) }} · {{ formatDate(template.uploadedAt) }}
            </p>
            <p v-if="template.remark" class="template-card__remark">{{ template.remark }}</p>
          </div>
          <el-button
            type="danger"
            plain
            size="small"
            @click="handleDelete(template)"
          >
            <el-icon><Delete /></el-icon>
            删除
          </el-button>
        </div>
        <div v-if="templates.length === 0 && !loading" class="template-list__empty">
          <p>暂无模板，点击上方按钮上传</p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.template-page {
  min-height: 100vh;
  background-color: #0E1117;
  color: #c9d1d9;
}

.template-content {
  max-width: 800px;
  margin: 0 auto;
  padding: 32px 24px;
}

.template-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 24px;
}

.template-header__title {
  font-size: 24px;
  font-weight: 700;
  color: #e6edf3;
  margin: 0;
}

.template-actions {
  margin-bottom: 24px;
}

.template-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.template-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
  background-color: #161b22;
  border: 1px solid #30363d;
  border-radius: 8px;
}

.template-card__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 8px;
  background-color: rgba(88, 166, 255, 0.1);
  color: #58a6ff;
  flex-shrink: 0;
}

.template-card__info {
  flex: 1;
  min-width: 0;
}

.template-card__name {
  font-size: 15px;
  font-weight: 600;
  color: #e6edf3;
  margin: 0 0 4px 0;
}

.template-card__meta {
  font-size: 12px;
  color: #8b949e;
  margin: 0;
}

.template-card__remark {
  font-size: 13px;
  color: #8b949e;
  margin: 4px 0 0 0;
}

.template-list__empty {
  padding: 48px 24px;
  text-align: center;
  color: #8b949e;
  background-color: #161b22;
  border: 1px dashed #30363d;
  border-radius: 8px;
}
</style>
