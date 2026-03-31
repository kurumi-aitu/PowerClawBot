<template>
  <div class="agents-container">
    <el-button type="primary" @click="showCreateDialog">{{ t('agents.create') }}</el-button>

    <el-table :data="agents" style="margin-top: 20px">
      <el-table-column prop="name" :label="t('agents.name')" />
      <el-table-column prop="describe" :label="t('agents.describe')" />
      <el-table-column :label="t('common.actions')" width="180">
        <template #default="{ row }">
          <el-button size="small" @click="editAgent(row)">{{ t('common.edit') }}</el-button>
          <el-button size="small" type="danger" @click="deleteAgent(row.name)">
            {{ t('common.delete') }}
          </el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { agentsApi, type Agent } from '../../api/agents';
import { ElMessage } from 'element-plus';

const { t } = useI18n();
const agents = ref<Agent[]>([]);

onMounted(async () => {
  await loadAgents();
});

const loadAgents = async () => {
  try {
    const res = await agentsApi.getAll();
    if (res.success && res.data) {
      agents.value = res.data;
    }
  } catch (error) {
    ElMessage.error(t('common.error'));
  }
};

const showCreateDialog = () => {
  // TODO: 实现创建对话框
  ElMessage.info('Create agent dialog (to be implemented)');
};

const editAgent = (agent: Agent) => {
  // TODO: 实现编辑对话框
  ElMessage.info('Edit agent dialog (to be implemented)');
};

const deleteAgent = async (name: string) => {
  try {
    const res = await agentsApi.delete(name);
    if (res.success) {
      ElMessage.success(t('common.success'));
      await loadAgents();
    }
  } catch (error) {
    ElMessage.error(t('common.error'));
  }
};
</script>

<style scoped>
.agents-container {
  padding: 20px;
}
</style>
