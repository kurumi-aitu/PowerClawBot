<template>
  <div class="agent-icon" :class="size">
    <span v-if="emoji" class="icon-emoji">{{ emoji }}</span>
    <div v-else-if="svg" class="icon-svg" v-html="svg"></div>
    <el-icon v-else>
      <Avatar />
    </el-icon>
  </div>
</template>

<script setup lang="ts">
import { Avatar } from '@element-plus/icons-vue';

interface Props {
  emoji?: string;
  svg?: string;
  size?: 'small' | 'medium' | 'large';
}

withDefaults(defineProps<Props>(), {
  emoji: '',
  svg: '',
  size: 'medium'
});
</script>

<style scoped>
.agent-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background-color: var(--el-fill-color-light);
  flex-shrink: 0;
}

.agent-icon.small {
  width: 24px;
  height: 24px;
  font-size: 14px;
}

.agent-icon.medium {
  width: 40px;
  height: 40px;
  font-size: 24px;
}

.agent-icon.large {
  width: 60px;
  height: 60px;
  font-size: 36px;
}

.icon-emoji {
  line-height: 1;
}

.icon-svg {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.icon-svg :deep(svg) {
  width: 60%;
  height: 60%;
  fill: currentColor;
}
</style>
