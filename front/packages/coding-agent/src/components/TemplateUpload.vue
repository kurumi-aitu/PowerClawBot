<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Upload, Delete, Document } from '@element-plus/icons-vue'
import { uploadTemplate, getTemplate, deleteTemplate, type TemplateInfo } from '../api/codingAgent'

const props = defineProps<{
  userId: string
}>()

const emit = defineEmits<{
  uploaded: []
}>()

// 模板信息
const template = ref<TemplateInfo | null>(null)
const isLoading = ref(false)
const isUploading = ref(false)
const isDeleting = ref(false)

// 加载模板信息
const loadTemplate = async () => {
  if (!props.userId) return

  isLoading.value = true
  try {
    template.value = await getTemplate(props.userId)
  } catch (error) {
    console.error('[TemplateUpload] 加载模板失败:', error)
  } finally {
    isLoading.value = false
  }
}

// 上传前检查
const beforeUpload = (file: File) => {
  const isValidType = file.name.endsWith('.rar') || file.name.endsWith('.zip')
  if (!isValidType) {
    ElMessage.error('只支持 .rar 或 .zip 格式的文件')
    return false
  }

  const isLt100M = file.size / 1024 / 1024 < 100
  if (!isLt100M) {
    ElMessage.error('文件大小不能超过 100MB')
    return false
  }

  return true
}

// 自定义上传
const handleUpload = async (options: any) => {
  if (!beforeUpload(options.file)) return

  isUploading.value = true
  try {
    await uploadTemplate(props.userId, options.file)
    ElMessage.success('模板上传成功')
    await loadTemplate()
    emit('uploaded')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '上传失败')
  } finally {
    isUploading.value = false
  }
}

// 删除模板
const handleDelete = async () => {
  isDeleting.value = true
  try {
    await deleteTemplate(props.userId)
    template.value = null
    ElMessage.success('模板已删除')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '删除失败')
  } finally {
    isDeleting.value = false
  }
}

// 格式化文件大小
const formatSize = (bytes: number) => {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

// 格式化时间
const formatTime = (isoStr: string) => {
  try {
    return new Date(isoStr).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return isoStr
  }
}

onMounted(() => {
  loadTemplate()
})
</script>

<template>
  <div class="template-upload">
    <!-- 已有模板 -->
    <div v-if="template" class="template-upload__info">
      <div class="template-upload__file">
        <el-icon :size="24" color="#409eff"><Document /></el-icon>
        <div class="template-upload__details">
          <span class="template-upload__name">{{ template.fileName }}</span>
          <span class="template-upload__meta">
            {{ formatSize(template.size) }} · {{ formatTime(template.uploadedAt) }}
          </span>
        </div>
        <el-button
          type="danger"
          text
          :icon="Delete"
          :loading="isDeleting"
          @click="handleDelete"
          title="删除模板"
        />
      </div>
    </div>

    <!-- 上传区域 -->
    <el-upload
      v-else
      class="template-upload__area"
      drag
      :http-request="handleUpload"
      :show-file-list="false"
      :disabled="isUploading"
    >
      <div v-if="isUploading" class="template-upload__loading">
        <el-icon class="is-loading" :size="40"><Upload /></el-icon>
        <span>正在上传...</span>
      </div>
      <div v-else class="template-upload__placeholder">
        <el-icon :size="40"><Upload /></el-icon>
        <span>将模板文件拖到此处，或<em>点击上传</em></span>
        <span class="template-upload__hint">支持 .rar 和 .zip 格式</span>
      </div>
    </el-upload>
  </div>
</template>

<style scoped>
.template-upload {
  width: 100%;
}

.template-upload__info {
  padding: 12px;
  border: 1px solid #30363d;
  border-radius: 8px;
  background-color: #0d1117;
}

.template-upload__file {
  display: flex;
  align-items: center;
  gap: 12px;
}

.template-upload__details {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.template-upload__name {
  font-size: 14px;
  color: #e6edf3;
  font-weight: 500;
}

.template-upload__meta {
  font-size: 12px;
  color: #8b949e;
}

.template-upload__area :deep(.el-upload) {
  width: 100%;
}

.template-upload__area :deep(.el-upload-dragger) {
  width: 100%;
  padding: 32px;
  background-color: #0d1117;
  border-color: #30363d;
}

.template-upload__area :deep(.el-upload-dragger:hover) {
  border-color: #409eff;
}

.template-upload__loading,
.template-upload__placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: #8b949e;
}

.template-upload__placeholder em {
  color: #409eff;
  font-style: normal;
}

.template-upload__hint {
  font-size: 12px;
  color: #4B5563;
}
</style>
