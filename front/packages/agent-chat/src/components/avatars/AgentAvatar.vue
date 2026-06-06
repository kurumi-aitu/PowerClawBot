<template>
  <div
    class="agent-avatar"
    :class="[sizeClass, { 'agent-avatar--group': isGroup }]"
    :style="avatarStyle"
  >
    <img v-if="src" :src="src" class="agent-avatar__image" alt="avatar" />
    <span v-else-if="emoji" class="agent-avatar__emoji">{{ emoji }}</span>
    <div v-else-if="svg" class="agent-avatar__svg" v-html="svg"></div>
    <span v-else-if="displayText" class="agent-avatar__text">{{ displayText }}</span>
    <User v-else :size="iconSize" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { User } from '@lucide/vue';

interface Props {
  /** 图片 URL */
  src?: string;
  /** Emoji 头像 */
  emoji?: string;
  /** SVG 内容 */
  svg?: string;
  /** 文字头像（取前2个字符） */
  text?: string;
  /** 智能体名称（兼容旧接口，等同于 text） */
  agentName?: string;
  /** 尺寸 */
  size?: 'small' | 'medium' | 'large';
  /** 自定义背景色 */
  color?: string;
  /** 是否为群组样式 */
  isGroup?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  src: '',
  emoji: '',
  svg: '',
  text: '',
  agentName: '',
  size: 'medium',
  color: '',
  isGroup: false
});

/** 实际显示的文字（优先 text，其次 agentName） */
const displayText = computed(() => {
  const raw = props.text || props.agentName;
  return raw ? raw.slice(0, 2) : '';
});

/** 尺寸 class */
const sizeClass = computed(() => props.size);

/** 图标尺寸（用于 fallback User 图标） */
const iconSize = computed(() => {
  switch (props.size) {
    case 'small': return 14;
    case 'large': return 24;
    default: return 18;
  }
});

/** 根据文字生成确定性颜色 */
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

/** 头像样式 */
const avatarStyle = computed(() => {
  if (props.isGroup) return {};
  if (props.color) return { backgroundColor: props.color };
  if (displayText.value) return { backgroundColor: generateColor(displayText.value) };
  return {};
});
</script>

<style scoped>
.agent-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background-color: #64748b;
  flex-shrink: 0;
  overflow: hidden;
  font-weight: 600;
  color: #fff;
  transition: all 0.2s ease;
  user-select: none;
}

/* 尺寸变体 */
.small {
  width: 24px;
  height: 24px;
  font-size: 11px;
}

.medium {
  width: 32px;
  height: 32px;
  font-size: 13px;
}

.large {
  width: 48px;
  height: 48px;
  font-size: 18px;
}

/* 群组样式 - amber 渐变 + 环 */
.agent-avatar--group {
  background: linear-gradient(135deg, #f59e0b, #ea580c);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.2), 0 0 0 3px #f59e0b;
}

/* 图片 */
.agent-avatar__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Emoji */
.agent-avatar__emoji {
  line-height: 1;
}

/* SVG */
.agent-avatar__svg {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.agent-avatar__svg :deep(svg) {
  width: 60%;
  height: 60%;
  fill: currentColor;
}

/* 文字 */
.agent-avatar__text {
  line-height: 1;
  user-select: none;
}
</style>
