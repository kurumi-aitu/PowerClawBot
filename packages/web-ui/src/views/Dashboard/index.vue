<template>
  <div class="dashboard-container">
    <h2>{{ t('menu.dashboard') }}</h2>
    <p>Dashboard page (to be implemented)</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
</script>

<style scoped>
.dashboard-container {
  padding: 20px;
}
</style>
