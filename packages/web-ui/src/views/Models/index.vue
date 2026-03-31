<template>
  <div class="models-container">
    <el-table :data="models">
      <el-table-column prop="id" label="Model ID" />
      <el-table-column prop="companyName" label="Company" />
      <el-table-column prop="description" label="Description" />
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { modelsApi } from '../../api/models';
import type { ModelInfo } from '@xyxandwxx/common';

const models = ref<ModelInfo[]>([]);

onMounted(async () => {
  const res = await modelsApi.getAll();
  if (res.success && res.data) models.value = res.data;
});
</script>

<style scoped>
.models-container {
  padding: 20px;
}
</style>
