<template>
  <div class="logs-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>日志列表</span>
          <div class="header-actions">
            <el-select v-model="filterLevel" placeholder="日志级别" style="width: 120px; margin-right: 12px" @change="loadLogs">
              <el-option label="全部" value="" />
              <el-option label="Info" value="info" />
              <el-option label="Warn" value="warn" />
              <el-option label="Error" value="error" />
              <el-option label="Debug" value="debug" />
            </el-select>
            <el-button type="danger" :icon="Delete" @click="clearLogs">清空</el-button>
            <el-button type="primary" :icon="Refresh" @click="loadLogs">刷新</el-button>
          </div>
        </div>
      </template>
      
      <el-table :data="logs" stripe v-loading="loading">
        <el-table-column prop="timestamp" label="时间" width="180">
          <template #default="{ row }">
            {{ formatDateTime(row.timestamp) }}
          </template>
        </el-table-column>
        <el-table-column prop="level" label="级别" width="100">
          <template #default="{ row }">
            <el-tag :type="getLevelType(row.level)">{{ row.level }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="message" label="消息" show-overflow-tooltip />
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewLog(row.id)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
    
    <el-dialog v-model="dialogVisible" title="日志详情" width="600px">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="ID">
          {{ currentLog.id }}
        </el-descriptions-item>
        <el-descriptions-item label="时间">
          {{ formatDateTime(currentLog.timestamp) }}
        </el-descriptions-item>
        <el-descriptions-item label="级别">
          <el-tag :type="getLevelType(currentLog.level)">{{ currentLog.level }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="消息">
          {{ currentLog.message }}
        </el-descriptions-item>
        <el-descriptions-item label="上下文" v-if="currentLog.context">
          <pre class="log-context">{{ JSON.stringify(currentLog.context, null, 2) }}</pre>
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import api from '@/services/api'
import { Delete, Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'

interface LogEntry {
  id: string
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
  timestamp: number
  context?: any
}

const logs = ref<LogEntry[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const filterLevel = ref('')
const currentLog = ref<LogEntry>({
  id: '',
  level: 'info',
  message: '',
  timestamp: 0
})

onMounted(() => {
  loadLogs()
})

async function loadLogs() {
  loading.value = true
  try {
    const response = await api.get('/logs/list', {
      params: { level: filterLevel.value, limit: 100 }
    })
    logs.value = response.logs || []
  } catch (error) {
    console.error('Failed to load logs:', error)
    ElMessage.error('加载日志列表失败')
  } finally {
    loading.value = false
  }
}

async function viewLog(id: string) {
  try {
    const response = await api.get(`/logs/${id}`)
    currentLog.value = response.log
    dialogVisible.value = true
  } catch (error) {
    console.error('Failed to load log:', error)
    ElMessage.error('加载日志详情失败')
  }
}

async function clearLogs() {
  try {
    await ElMessageBox.confirm('确定要清空所有日志吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
    
    await api.delete('/logs/clear')
    logs.value = []
    ElMessage.success('日志已清空')
  } catch (error) {
    if (error !== 'cancel') {
      console.error('Failed to clear logs:', error)
      ElMessage.error('清空日志失败')
    }
  }
}

function formatDateTime(timestamp: number) {
  return new Date(timestamp).toLocaleString('zh-CN')
}

function getLevelType(level: string) {
  const typeMap: Record<string, any> = {
    info: 'info',
    warn: 'warning',
    error: 'danger',
    debug: ''
  }
  return typeMap[level] || ''
}
</script>

<style scoped lang="scss">
.logs-container {
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 600;
    
    .header-actions {
      display: flex;
      align-items: center;
    }
  }
  
  .log-context {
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
