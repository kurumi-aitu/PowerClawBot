<template>
  <div class="skills-container">
    <el-button type="primary">{{ t('skills.create') }}</el-button>
    <el-table :data="skills" style="margin-top: 20px">
      <el-table-column prop="name" :label="t('skills.name')" />
      <el-table-column prop="describe" :label="t('skills.describe')" />
      <el-table-column prop="global" :label="t('skills.global')" width="100" />
    </el-table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';
import { skillsApi } from '../../api/skills';
import type { ISkill } from '@xyxandwxx/common';

const { t } = useI18n();
const skills = ref<ISkill[]>([]);

onMounted(async () => {
  const res = await skillsApi.getAll();
  if (res.success && res.data) skills.value = res.data;
});
</script>

<style scoped>
.skills-container {
  padding: 20px;
}
</style>
