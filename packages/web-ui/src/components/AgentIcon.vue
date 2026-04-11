<template>
  <div class="agent-icon" :class="size" :style="iconStyle">
    <img v-if="src" :src="src" class="icon-image" alt="avatar" />
    <span v-else-if="emoji" class="icon-emoji">{{ emoji }}</span>
    <div v-else-if="svg" class="icon-svg" v-html="svg"></div>
    <span v-else-if="text" class="icon-text">{{ text }}</span>
    <el-icon v-else>
      <Avatar />
    </el-icon>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Avatar } from '@element-plus/icons-vue';

interface Props {
  src?: string;      // 图片 URL
  emoji?: string;    // Emoji 头像
  svg?: string;      // SVG 内容
  text?: string;     // 文字头像（取前2个字符）
  size?: 'small' | 'medium' | 'large';
  color?: string;    // 自定义背景色
}

const props = withDefaults(defineProps<Props>(), {
  src: '',
  emoji: '',
  svg: '',
  text: '',
  size: 'medium',
  color: ''
});

// 根据文字生成确定性颜色
const generateColor = (text: string): string => {
  if (!text) return '#409eff';
  const colors = [
    '#409eff', '#67c23a', '#e6a23c', '#f56c6c', '#909399',
    '#9254de', '#36cfc9', '#ff9c6e', '#ff7875', '#a0d911',
    '#13c2c2', '#1890ff', '#722ed1', '#eb2f96', '#fa541c'
  ];
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = text.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

const iconStyle = computed(() => {
  if (props.color) {
    return { backgroundColor: props.color };
  }
  if (props.text) {
    return { backgroundColor: generateColor(props.text) };
  }
  return {};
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

.icon-image {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}

.icon-text {
  font-size: 0.5em;
  font-weight: 600;
  color: #fff;
  line-height: 1;
  user-select: none;
}
</style>
