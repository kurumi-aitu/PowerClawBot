<template>
  <div class="agents-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>智能体列表</span>
          <el-button type="primary" :icon="Refresh" @click="loadAgents">刷新</el-button>
        </div>
      </template>
      
      <el-table :data="agents" stripe v-loading="loading">
        <el-table-column prop="name" label="智能体名称" width="200" />
        <el-table-column prop="description" label="描述" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewAgent(row.name)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
    
    <el-dialog v-model="dialogVisible" title="智能体详情" width="700px">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="名称">
          {{ currentAgent.name }}
        </el-descriptions-item>
        <el-descriptions-item label="描述">
          {{ currentAgent.description }}
        </el-descriptions-item>
        <el-descriptions-item label="技能">
          <el-tag
            v-for="skill in currentAgent.skills"
            :key="skill"
            style="margin-right: 8px; margin-bottom: 8px"
          >
            {{ skill }}
          </el-tag>
          <span v-if="!currentAgent.skills || currentAgent.skills.length === 0">无</span>
        </el-descriptions-item>
        <el-descriptions-item label="知识库">
          <el-tag
            v-for="kb in currentAgent.knowledge"
            :key="kb"
            style="margin-right: 8px; margin-bottom: 8px"
            type="success"
          >
            {{ kb }}
          </el-tag>
          <span v-if="!currentAgent.knowledge || currentAgent.knowledge.length === 0">无</span>
        </el-descriptions-item>
        <el-descriptions-item label="工具">
          <el-tag
            v-for="tool in currentAgent.tools"
            :key="tool"
            style="margin-right: 8px; margin-bottom: 8px"
            type="warning"
          >
            {{ tool }}
          </el-tag>
          <span v-if="!currentAgent.tools || currentAgent.tools.length === 0">无</span>
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import api from '@/services/api'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

interface Agent {
  name: string
  description: string
  skills?: string[]
  knowledge?: string[]
  tools?: string[]
}

const agents = ref<Agent[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const currentAgent = ref<Agent>({
  name: '',
  description: '',
  skills: [],
  knowledge: [],
  tools: []
})

onMounted(() => {
  loadAgents()
})

async function loadAgents() {
  loading.value = true
  try {
    const response = await api.get('/agents/list')
    agents.value = response.agents || []
  } catch (error) {
    console.error('Failed to load agents:', error)
    ElMessage.error('加载智能体列表失败')
  } finally {
    loading.value = false
  }
}

async function viewAgent(name: string) {
  try {
    const response = await api.get(`/agents/${name}`)
    currentAgent.value = response
    dialogVisible.value = true
  } catch (error) {
    console.error('Failed to load agent:', error)
    ElMessage.error('加载智能体详情失败')
  }
}
</script>

<style scoped lang="scss">
.agents-container {
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 600;
  }
}
</style>
