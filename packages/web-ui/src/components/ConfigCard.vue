<template>
  <el-card class="config-card" :class="{ 'is-enabled': modelValue }" shadow="hover">
    <div class="card-header">
      <div class="card-info">
        <div class="card-icon" v-if="icon">
          <el-icon><component :is="icon" /></el-icon>
        </div>
        <div class="card-text">
          <h4 class="card-title">{{ title }}</h4>
          <p class="card-description">{{ description }}</p>
        </div>
      </div>
      <el-switch
        :model-value="modelValue"
        @update:model-value="$emit('update:modelValue', $event)"
        :disabled="disabled"
      />
    </div>
    <!-- 标签插槽 -->
    <div v-if="$slots.tags" class="card-tags">
      <slot name="tags" />
    </div>
    <div v-if="$slots.default && modelValue" class="card-content">
      <slot />
    </div>
  </el-card>
</template>

<script setup lang="ts">
interface Props {
  title: string;
  description?: string;
  icon?: any;
  modelValue: boolean;
  disabled?: boolean;
}

defineProps<Props>();
defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
}>();
</script>

<style scoped>
.config-card {
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.config-card:hover {
  transform: translateY(-2px);
}

.config-card.is-enabled {
  border-color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.card-info {
  display: flex;
  gap: 12px;
  flex: 1;
  min-width: 0;
}

.card-icon {
  font-size: 24px;
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.card-text {
  flex: 1;
  min-width: 0;
}

.card-title {
  margin: 0 0 4px 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-description {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-content {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.card-tags {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
</style>
