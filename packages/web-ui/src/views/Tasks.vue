<template>
  <div class="tasks-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>任务列表</span>
          <el-button type="primary" :icon="Plus" @click="showCreateDialog">创建任务</el-button>
        </div>
      </template>
      
      <el-table :data="tasks" stripe v-loading="loading">
        <el-table-column prop="name" label="任务名称" width="200" />
        <el-table-column prop="description" label="描述" show-overflow-tooltip />
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">{{ getStatusText(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewTask(row.id)">查看</el-button>
            <el-button type="danger" link @click="deleteTask(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
    
    <el-card style="margin-top: 20px">
      <template #header>
        <div class="card-header">
          <span>定时任务</span>
          <el-button type="primary" :icon="Plus" @click="showScheduledDialog">创建定时任务</el-button>
        </div>
      </template>
      
      <el-table :data="scheduledTasks" stripe v-loading="loading">
        <el-table-column prop="name" label="任务名称" width="200" />
        <el-table-column prop="description" label="描述" show-overflow-tooltip />
        <el-table-column prop="schedule" label="调度规则" width="150" />
        <el-table-column prop="enabled" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.enabled ? 'success' : 'info'">
              {{ row.enabled ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="nextRun" label="下次运行" width="180">
          <template #default="{ row }">
            {{ row.nextRun ? formatDateTime(row.nextRun) : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="editScheduledTask(row)">编辑</el-button>
            <el-button type="danger" link @click="deleteScheduledTask(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
    
    <el-dialog v-model="taskDialogVisible" :title="taskDialogTitle" width="600px">
      <el-form :model="taskForm" label-width="100px">
        <el-form-item label="任务名称">
          <el-input v-model="taskForm.name" placeholder="请输入任务名称" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="taskForm.description"
            type="textarea"
            :rows="3"
            placeholder="请输入任务描述"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="taskDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveTask" :loading="saving">保存</el-button>
      </template>
    </el-dialog>
    
    <el-dialog v-model="taskDetailDialogVisible" title="任务详情" width="600px">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="任务名称">
          {{ currentTask.name }}
        </el-descriptions-item>
        <el-descriptions-item label="描述">
          {{ currentTask.description }}
        </el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="getStatusType(currentTask.status)">
            {{ getStatusText(currentTask.status) }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="创建时间">
          {{ formatDateTime(currentTask.createdAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="更新时间">
          {{ formatDateTime(currentTask.updatedAt) }}
        </el-descriptions-item>
        <el-descriptions-item label="结果" v-if="currentTask.result">
          <pre class="task-result">{{ JSON.stringify(currentTask.result, null, 2) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import api from '@/services/api'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'

interface Task {
  id: string
  name: string
  description: string
  status: 'pending' | 'running' | 'completed' | 'failed'
  createdAt: number
  updatedAt: number
  result?: any
}

interface ScheduledTask {
  id: string
  name: string
  description: string
  schedule: string
  enabled: boolean
  lastRun?: number
  nextRun?: number
}

const tasks = ref<Task[]>([])
const scheduledTasks = ref<ScheduledTask[]>([])
const loading = ref(false)
const saving = ref(false)

const taskDialogVisible = ref(false)
const taskDialogTitle = ref('创建任务')
const taskForm = ref({
  name: '',
  description: ''
})

const taskDetailDialogVisible = ref(false)
const currentTask = ref<Task>({
  id: '',
  name: '',
  description: '',
  status: 'pending',
  createdAt: 0,
  updatedAt: 0
})

onMounted(() => {
  loadTasks()
  loadScheduledTasks()
})

async function loadTasks() {
  loading.value = true
  try {
    const response = await api.get('/tasks/list')
    tasks.value = response.tasks || []
  } catch (error) {
    console.error('Failed to load tasks:', error)
    ElMessage.error('加载任务列表失败')
  } finally {
    loading.value = false
  }
}

async function loadScheduledTasks() {
  loading.value = true
  try {
    const response = await api.get('/tasks/scheduled/list')
    scheduledTasks.value = response.scheduledTasks || []
  } catch (error) {
    console.error('Failed to load scheduled tasks:', error)
    ElMessage.error('加载定时任务列表失败')
  } finally {
    loading.value = false
  }
}

function showCreateDialog() {
  taskDialogTitle.value = '创建任务'
  taskForm.value = { name: '', description: '' }
  taskDialogVisible.value = true
}

async function saveTask() {
  if (!taskForm.value.name) {
    ElMessage.warning('请输入任务名称')
    return
  }
  
  saving.value = true
  try {
    await api.post('/tasks/create', taskForm.value)
    ElMessage.success('任务创建成功')
    taskDialogVisible.value = false
    loadTasks()
  } catch (error) {
    console.error('Failed to create task:', error)
    ElMessage.error('创建任务失败')
  } finally {
    saving.value = false
  }
}

async function viewTask(id: string) {
  try {
    const response = await api.get(`/tasks/${id}`)
    currentTask.value = response.task
    taskDetailDialogVisible.value = true
  } catch (error) {
    console.error('Failed to load task:', error)
    ElMessage.error('加载任务详情失败')
  }
}

async function deleteTask(id: string) {
  try {
    await ElMessageBox.confirm('确定要删除这个任务吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    await api.delete(`/tasks/${id}`)
    ElMessage.success('任务删除成功')
    loadTasks()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete task:', error)
      ElMessage.error('删除任务失败')
    }
  }
}

function showScheduledDialog() {
  ElMessage.info('定时任务创建功能待实现')
}

function editScheduledTask(task: ScheduledTask) {
  ElMessage.info('定时任务编辑功能待实现')
}

async function deleteScheduledTask(id: string) {
  try {
    await ElMessageBox.confirm('确定要删除这个定时任务吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    await api.delete(`/tasks/scheduled/${id}`)
    ElMessage.success('定时任务删除成功')
    loadScheduledTasks()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to delete scheduled task:', error)
      ElMessage.error('删除定时任务失败')
    }
  }
}

function formatDateTime(timestamp: number) {
  return new Date(timestamp).toLocaleString('zh-CN')
}

function getStatusType(status: string) {
  const typeMap: Record<string, any> = {
    pending: 'info',
    running: 'warning',
    completed: 'success',
    failed: 'danger'
  }
  return typeMap[status] || ''
}

function getStatusText(status: string) {
  const textMap: Record<string, string> = {
    pending: '待执行',
    running: '执行中',
    completed: '已完成',
    failed: '失败'
  }
  return textMap[status] || status
}
</script>

<style scoped lang="scss">
.tasks-container {
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 600;
  }
  
  .task-result {
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 300px;
    overflow-y: auto;
    background-color: #f5f7fa;
    padding: 12px;
    border-radius: 4px;
    font-size: 12px;
  }
}
</style>
