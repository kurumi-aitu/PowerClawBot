<template>
  <div
    class="agent-avatar"
    :class="[
      sizeClass,
      isGroup ? 'group-style' : 'agent-style'
    ]"
  >
    <img
      v-if="avatarSrc?.trim()"
      :src="avatarSrc"
      :alt="agentName"
      class="avatar-image"
    />
    <span v-else class="avatar-text">{{ avatarText }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  agentName: string;
  avatarSrc?: string;
  size?: 'small' | 'medium' | 'large';
  isGroup?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  size: 'medium',
  isGroup: false,
  avatarSrc: ''
});

const sizeClass = computed(() => `size-${props.size}`);

const avatarText = computed(() => {
  return props.agentName?.slice(0, 2) || '?';
});
</script>

<style scoped>
.agent-avatar {
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  font-weight: 600;
  color: #fff;
  transition: all 0.2s ease;
  user-select: none;
}

/* Size variants */
.size-small {
  width: 32px;
  height: 32px;
  font-size: 12px;
}

.size-medium {
  width: 40px;
  height: 40px;
  font-size: 14px;
}

.size-large {
  width: 48px;
  height: 48px;
  font-size: 16px;
}

/* Agent style - slate background */
.agent-style {
  background-color: #64748b;
}

/* Group style - amber gradient + ring */
.group-style {
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  box-shadow: 0 0 0 2px #fff, 0 0 0 4px #f59e0b;
}

.avatar-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-text {
  line-height: 1;
}
</style>
