<template>
  <div class="tools-container">
    <el-table :data="tools">
      <el-table-column prop="name" label="Name" />
      <el-table-column prop="describe" label="Description" />
      <el-table-column label="Actions" width="150">
        <template #default="{ row }">
          <el-button size="small" @click="testTool(row.name)">Test</el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { toolsApi } from '../../api/tools';
import { ElMessage } from 'element-plus';
import type { ITools } from '@xyxandwxx/common';

const tools = ref<ITools[]>([]);

onMounted(async () => {
  const res = await toolsApi.getAll();
  if (res.success && res.data) tools.value = res.data;
});

const testTool = (name: string) => {
  ElMessage.info(`Test tool: ${name} (to be implemented)`);
};
</script>

<style scoped>
.tools-container {
  padding: 20px;
}
</style>
