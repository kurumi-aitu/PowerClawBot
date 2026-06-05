<template>
  <div v-if="agentName" class="tokens-bar">
    <span class="tokens-bar__name">{{ agentName }}</span>
    <span class="tokens-bar__value">{{ formatTokens(tokens) }}</span>
    <div class="tokens-bar__track-wrapper">
      <div class="tokens-bar__track">
        <div
          class="tokens-bar__fill"
          :class="colorClass"
          :style="{ width: `${fillPercent}%` }"
        />
        <!-- 刻度线 -->
        <div class="tokens-bar__tick tokens-bar__tick--32k" />
        <div class="tokens-bar__tick tokens-bar__tick--64k" />
        <div class="tokens-bar__tick tokens-bar__tick--128k" />
        <div class="tokens-bar__tick tokens-bar__tick--256k" />
        <div class="tokens-bar__tick tokens-bar__tick--512k" />
      </div>
      <!-- 刻度标签 -->
      <div class="tokens-bar__labels">
        <span>0</span>
        <span>128K</span>
        <span>256K</span>
        <span>512K</span>
        <span>1M</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface Props {
  /** 当前智能体名称 */
  agentName: string;
  /** 当前 token 数量 */
  tokens: number;
  /** 最大 token 容量，默认 1M (1024 * 1024) */
  maxTokens?: number;
}

const props = withDefaults(defineProps<Props>(), {
  maxTokens: 1024 * 1024
});

/** 填充百分比 */
const fillPercent = computed(() =>
  Math.min((props.tokens / props.maxTokens) * 100, 100)
);

/** 格式化 token 数值 */
const formatTokens = (tokens: number): string => {
  if (tokens >= 1024 * 1024) return `${(tokens / (1024 * 1024)).toFixed(1)}M`;
  if (tokens >= 1024) return `${(tokens / 1024).toFixed(1)}K`;
  return tokens.toString();
};

/** 能量条颜色 */
const colorClass = computed(() => {
  if (props.tokens >= 256 * 1024) return 'tokens-bar__fill--red';
  if (props.tokens >= 128 * 1024) return 'tokens-bar__fill--amber';
  return 'tokens-bar__fill--emerald';
});
</script>

<style scoped>
.tokens-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
}

.tokens-bar__name {
  font-size: 12px;
  color: var(--ia-text-secondary, #8b949e);
  max-width: 80px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex-shrink: 0;
}

.tokens-bar__value {
  font-size: 12px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: var(--ia-text, #c9d1d9);
  font-weight: 500;
  flex-shrink: 0;
}

.tokens-bar__track-wrapper {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tokens-bar__track {
  position: relative;
  width: 100%;
  height: 10px;
  border-radius: 3px;
  border: 1px solid var(--ia-border, #444c56);
  background-color: rgba(255, 255, 255, 0.05);
  overflow: hidden;
}

.tokens-bar__fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  transition: width 0.5s ease;
}

.tokens-bar__fill--emerald {
  background-color: #10b981;
}

.tokens-bar__fill--amber {
  background-color: #f59e0b;
}

.tokens-bar__fill--red {
  background-color: #ef4444;
}

.tokens-bar__tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background-color: var(--ia-border, #444c56);
}

.tokens-bar__tick--32k  { left: 3.125%; }
.tokens-bar__tick--64k  { left: 6.25%; }
.tokens-bar__tick--128k { left: 12.5%; }
.tokens-bar__tick--256k { left: 25%; }
.tokens-bar__tick--512k { left: 50%; }

.tokens-bar__labels {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  font-family: 'SF Mono', 'Fira Code', monospace;
  color: var(--ia-text-secondary, #8b949e);
  user-select: none;
  pointer-events: none;
}
</style>
