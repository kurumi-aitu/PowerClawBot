<template>
  <div class="skills-container">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>技能列表</span>
          <el-button type="primary" :icon="Refresh" @click="loadSkills">刷新</el-button>
        </div>
      </template>
      
      <el-table :data="skills" stripe v-loading="loading">
        <el-table-column prop="name" label="技能名称" width="200" />
        <el-table-column prop="describe" label="描述" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link @click="viewSkill(row.name)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
    
    <el-dialog v-model="dialogVisible" title="技能详情" width="600px">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="技能名称">
          {{ currentSkill.name }}
        </el-descriptions-item>
        <el-descriptions-item label="描述">
          {{ currentSkill.describe }}
        </el-descriptions-item>
        <el-descriptions-item label="提示词">
          <div class="prompt-content">{{ currentSkill.prompt }}</div>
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

interface Skill {
  name: string
  describe: string
  prompt?: string
}

const skills = ref<Skill[]>([])
const loading = ref(false)
const dialogVisible = ref(false)
const currentSkill = ref<Skill>({ name: '', describe: '', prompt: '' })

onMounted(() => {
  loadSkills()
})

async function loadSkills() {
  loading.value = true
  try {
    const response = await api.get('/skills/list')
    skills.value = response.skills || []
  } catch (error) {
    console.error('Failed to load skills:', error)
    ElMessage.error('加载技能列表失败')
  } finally {
    loading.value = false
  }
}

async function viewSkill(name: string) {
  try {
    const response = await api.get(`/skills/${name}`)
    currentSkill.value = response
    dialogVisible.value = true
  } catch (error) {
    console.error('Failed to load skill:', error)
    ElMessage.error('加载技能详情失败')
  }
}
</script>

<style scoped lang="scss">
.skills-container {
  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 16px;
    font-weight: 600;
  }
  
  .prompt-content {
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 300px;
    overflow-y: auto;
  }
}
</style>
