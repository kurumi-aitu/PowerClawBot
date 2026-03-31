<template>
  <div class="settings-container">
    <h2>{{ t('settings.title') }}</h2>
    <p>Settings page (to be implemented)</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n';
const { t } = useI18n();
</script>

<style scoped>
.settings-container {
  padding: 20px;
}
</style>
