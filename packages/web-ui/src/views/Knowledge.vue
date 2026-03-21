<template>
  <div class="knowledge-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>知识库列表</span>
          <div class="header-actions">
            <el-button type="primary" :icon="Upload" @click="showUploadDialog">上传文件</el-button>
            <el-button type="success" :icon="Plus" @click="showCreateDialog">创建知识库</el-button>
          </div>
        </div>
      </template>
      
      <el-table :data="knowledgeBases" stripe v-loading="loading">
        <el-table-column prop="name" label="名称" width="200" />
        <el-table-column prop="description" label="描述" show-overflow-tooltip />
        <el-table-column prop="type" label="类型" width="100">
          <template #default="{ row }">
            <el-tag :type="getTypeType(row.type)">{{ getTypeText(row.type) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="path" label="路径" show-overflow-tooltip />
        <el-table-column prop="size" label="大小" width="100">
          <template #default="{ row }">
            {{ row.size ? formatSize(row.size) : '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewKnowledge(row.id)">查看</el-button>
            <el-button type="warning" link @click="editKnowledge(row)">编辑</el-button>
            <el-button type="danger" link @click="deleteKnowledge(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
    
    <el-dialog v-model="createDialogVisible" title="创建知识库" width="600px">
      <el-form :model="createForm" label-width="100px">
        <el-form-item label="名称">
          <el-input v-model="createForm.name" placeholder="请输入知识库名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="createForm.description"
            type="textarea"
            :rows="3"
            placeholder="请输入知识库描述"
          />
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="createForm.type" placeholder="请选择类型">
            <el-option label="文件" value="file" />
            <el-option label="目录" value="directory" />
            <el-option label="URL" value="url" />
          </el-select>
        </el-form-item>
        <el-form-item label="路径">
          <el-input v-model="createForm.path" placeholder="请输入路径" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="createKnowledge" :loading="saving">创建</el-button>
      </template>
    </el-dialog>
    
    <el-dialog v-model="editDialogVisible" title="编辑知识库" width="600px">
      <el-form :model="editForm" label-width="100px">
        <el-form-item label="名称">
          <el-input v-model="editForm.name" placeholder="请输入知识库名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="editForm.description"
            type="textarea"
            :rows="3"
            placeholder="请输入知识库描述"
          />
        </el-form-item>
        <el-form-item label="类型">
          <el-select v-model="editForm.type" placeholder="请选择类型">
            <el-option label="文件" value="file" />
            <el-option label="目录" value="directory" />
            <el-option label="URL" value="url" />
          </el-select>
        </el-form-item>
        <el-form-item label="路径">
          <el-input v-model="editForm.path" placeholder="请输入路径" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="updateKnowledge" :loading="saving">保存</el-button>
      </template>
    </el-dialog>
    
    <el-dialog v-model="uploadDialogVisible" title="上传文件" width="500px">
      <el-upload
        drag
        :auto-upload="false"
        :on-change="handleFileChange"
        :file-list="fileList"
      >
        <el-icon :size="50"><UploadFilled /></el-icon>
        <div style="margin-top: 16px">拖拽文件到此处或点击上传</div>
      </el-upload>
      <template #footer>
        <el-button @click="uploadDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="uploadFile" :loading="uploading">上传</el-button>
      </template>
    </el-dialog>
    
    <el-dialog v-model="detailDialogVisible" title="知识库详情" width="600px">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="名称">
          {{ currentKnowledge.name }}
        </el-descriptions-item>
        <el-descriptions-item label="描述">
          {{ currentKnowledge.description }}
        </el-descriptions-item>
        <el-descriptions-item label="类型">
          <el-tag :type="getTypeType(currentKnowledge.type)">
            {{ getTypeText(currentKnowledge.type) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="路径">
          {{ currentKnowledge.path }}
        </el-descriptions-item>
        <el-descriptions-item label="大小">
          {{ currentKnowledge.size ? formatSize(currentKnowledge.size) : '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">
          {{ formatDateTime(currentKnowledge.createdAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="更新时间">
          {{ formatDateTime(currentKnowledge.updatedAt) }}
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import api from '@/services/api'
import { Upload, Plus, UploadFilled } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { UploadFile, UploadUserFile } from 'element-plus'

interface KnowledgeBase {
  id: string
  name: string
  description: string
  type: 'file' | 'directory' | 'url'
  path: string
  size?: number
  createdAt: number
  updatedAt: number
}

const knowledgeBases = ref<KnowledgeBase[]>([])
const loading = ref(false)
const saving = ref(false)
const uploading = ref(false)

const createDialogVisible = ref(false)
const createForm = ref({
  name: '',
  description: '',
  type: 'file' as 'file' | 'directory' | 'url',
  path: ''
})

const editDialogVisible = ref(false)
const editForm = ref({
  id: '',
  name: '',
  description: '',
  type: 'file' as 'file' | 'directory' | 'url',
  path: ''
})

const uploadDialogVisible = ref(false)
const fileList = ref<UploadUserFile[]>([])

const detailDialogVisible = ref(false)
const currentKnowledge = ref<KnowledgeBase>({
  id: '',
  name: '',
  description: '',
  type: 'file',
  path: '',
  createdAt: 0,
  updatedAt: 0
})

onMounted(() => {
  loadKnowledgeBases()
})

async function loadKnowledgeBases() {
  loading.value = true
  try {
    const response = await api.get('/knowledge/list')
    knowledgeBases.value = response.knowledgeBases || []
  } catch (error) {
    console.error('Failed to load knowledge bases:', error)
    ElMessage.error('加载知识库列表失败')
  } finally {
    loading.value = false
  }
}

function showCreateDialog() {
  createForm.value = { name: '', description: '', type: 'file', path: '' }
  createDialogVisible.value = true
}

async function createKnowledge() {
  if (!createForm.value.name || !createForm.value.type || !createForm.value.path) {
    ElMessage.warning('请填写完整信息')
    return
  }
  
  saving.value = true
  try {
    await api.post('/knowledge/create', createForm.value)
    ElMessage.success('知识库创建成功')
    createDialogVisible.value = false
    loadKnowledgeBases()
  } catch (error) {
    console.error('Failed to create knowledge base:', error)
    ElMessage.error('创建知识库失败')
  } finally {
    saving.value = false
  }
}

function editKnowledge(kb: KnowledgeBase) {
  editForm.value = {
    id: kb.id,
    name: kb.name,
    description: kb.description,
    type: kb.type,
    path: kb.path
  }
  editDialogVisible.value = true
}

async function updateKnowledge() {
  if (!editForm.value.name || !editForm.value.type || !editForm.value.path) {
    ElMessage.warning('请填写完整信息')
    return
  }
  
  saving.value = true
  try {
    await api.put(`/knowledge/${editForm.value.id}`, editForm.value)
    ElMessage.success('知识库更新成功')
    editDialogVisible.value = false
    loadKnowledgeBases()
  } catch (error) {
    console.error('Failed to update knowledge base:', error)
    ElMessage.error('更新知识库失败')
  } finally {
    saving.value = false
  }
}

async function deleteKnowledge(id: string) {
  try {
    await ElMessageBox.confirm('确定要删除这个知识库吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    await api.delete(`/knowledge/${id}`)
    ElMessage.success('知识库删除成功')
    loadKnowledgeBases()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete knowledge base:', error)
      ElMessage.error('删除知识库失败')
    }
  }
}

function showUploadDialog() {
  fileList.value = []
  uploadDialogVisible.value = true
}

function handleFileChange(file: UploadFile) {
  fileList.value = [file]
}

async function uploadFile() {
  if (fileList.value.length === 0) {
    ElMessage.warning('请选择文件')
    return
  }
  
  uploading.value = true
  try {
    const formData = new FormData()
    formData.append('file', fileList.value[0].raw as File)
    
    await api.post('/knowledge/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    })
    
    ElMessage.success('文件上传成功')
    uploadDialogVisible.value = false
    loadKnowledgeBases()
  } catch (error) {
    console.error('Failed to upload file:', error)
    ElMessage.error('文件上传失败')
  } finally {
    uploading.value = false
  }
}

async function viewKnowledge(id: string) {
  try {
    const response = await api.get(`/knowledge/${id}`)
    currentKnowledge.value = response.knowledgeBase
    detailDialogVisible.value = true
  } catch (error) {
    console.error('Failed to load knowledge base:', error)
    ElMessage.error('加载知识库详情失败')
  }
}

function formatDateTime(timestamp: number) {
  return new Date(timestamp).toLocaleString('zh-CN')
}

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
}

function getTypeType(type: string) {
  const typeMap: Record<string, any> = {
    file: 'primary',
    directory: 'success',
    url: 'warning'
  }
  return typeMap[type] || ''
}

function getTypeText(type: string) {
  const textMap: Record<string, string> = {
    file: '文件',
    directory: '目录',
    url: 'URL'
  }
  return textMap[type] || type
}
</script>

<style scoped lang="scss">
.knowledge-container {
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 600;
    
    .header-actions {
      display: flex;
      gap: 12px;
    }
  }
}
</style>
