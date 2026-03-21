<template>
  <div class="tools-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>工具列表</span>
          <el-button type="primary" :icon="Refresh" @click="loadTools">刷新</el-button>
        </div>
      </template>
      
      <el-table :data="tools" stripe v-loading="loading">
        <el-table-column prop="name" label="工具名称" width="200" />
        <el-table-column prop="describe" label="描述" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewTool(row.name)">查看</el-button>
            <el-button type="success" link @click="testTool(row.name)">测试</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
    
    <el-dialog v-model="dialogVisible" title="工具详情" width="700px">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="名称">
          {{ currentTool.name }}
        </el-descriptions-item>
        <el-descriptions-item label="描述">
          {{ currentTool.describe }}
        </el-descriptions-item>
        <el-descriptions-item label="参数">
          <div class="args-content">
            <div v-if="currentTool.args && currentTool.args.length > 0">
              <div v-for="(arg, index) in currentTool.args" :key="index" class="arg-item">
                <el-tag>{{ arg }}</el-tag>
              </div>
            </div>
            <span v-else>无参数</span>
          </div>
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
    
    <el-dialog v-model="testDialogVisible" title="测试工具" width="600px">
      <el-form :model="testForm" label-width="100px">
        <el-form-item label="工具名称">
          <el-input v-model="testForm.name" disabled />
        </el-form-item>
        <el-form-item label="参数 (JSON)">
          <el-input
            v-model="testForm.argsJson"
            type="textarea"
            :rows="8"
            placeholder='{"key": "value"}'
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="testDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="executeTest" :loading="testing">测试</el-button>
      </template>
    </el-dialog>
    
    <el-dialog v-model="resultDialogVisible" title="测试结果" width="700px">
      <el-alert
        :title="testResult.success ? '测试成功' : '测试失败'"
        :type="testResult.success ? 'success' : 'error'"
        :closable="false"
        style="margin-bottom: 16px"
      />
      <div class="result-content">
        <pre>{{ JSON.stringify(testResult.result, null, 2) }}</pre>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import api from '@/services/api'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

interface Tool {
  name: string
  describe: string
  args?: string[]
}

const tools = ref<Tool[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const currentTool = ref<Tool>({ name: '', describe: '', args: [] })

const testDialogVisible = ref(false)
const testing = ref(false)
const testForm = ref({
  name: '',
  argsJson: '{}'
})

const resultDialogVisible = ref(false)
const testResult = ref({
  success: false,
  result: null
})

onMounted(() => {
  loadTools()
})

async function loadTools() {
  loading.value = true
  try {
    const response = await api.get('/tools/list')
    tools.value = response.tools || []
  } catch (error) {
    console.error('Failed to load tools:', error)
    ElMessage.error('加载工具列表失败')
  } finally {
    loading.value = false
  }
}

async function viewTool(name: string) {
  try {
    const response = await api.get(`/tools/${name}`)
    currentTool.value = response
    dialogVisible.value = true
  } catch (error) {
    console.error('Failed to load tool:', error)
    ElMessage.error('加载工具详情失败')
  }
}

function testTool(name: string) {
  testForm.value.name = name
  testForm.value.argsJson = '{}'
  testDialogVisible.value = true
}

async function executeTest() {
  try {
    const args = JSON.parse(testForm.value.argsJson)
    testing.value = true
    
    const response = await api.post('/tools/test', {
      name: testForm.value.name,
      args
    })
    
    testResult.value = {
      success: true,
      result: response.result
    }
    
    testDialogVisible.value = false
    resultDialogVisible.value = true
  } catch (error) {
    console.error('Failed to test tool:', error)
    ElMessage.error('测试工具失败')
  } finally {
    testing.value = false
  }
}
</script>

<style scoped lang="scss">
.tools-container {
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 600;
  }
  
  .args-content {
    .arg-item {
      display: inline-block;
      margin-right: 8px;
      margin-bottom: 8px;
    }
  }
  
  .result-content {
    pre {
      white-space: pre-wrap;
      word-break: break-word;
      max-height: 400px;
      overflow-y: auto;
      background-color: #f5f7fa;
      padding: 16px;
      border-radius: 4px;
      font-size: 12px;
    }
  }
}
</style>
