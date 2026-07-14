<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { useChatStore } from '../../../stores/chat.js';
import { useUserStore } from '../../../stores/user.js';
import { basicCatalog, LitComponentApi } from '@a2ui/lit/v0_9';
// @ts-ignore - MessageProcessor 类型定义问题
import { A2uiMessage, MessageProcessor } from '@a2ui/web_core/v0_9';
import { SpecialEventNames, type SpecialEventData, A2UIUpdateComponentsEvent, A2UIUpdateDataModelEvent, A2UIMessage } from '../../../constants/events.js';
import { messagesApi } from '@xyxandwxx/api-gateway/api';
import type { ToolCallGroup, ToolCallInfo, HistoryMessage } from '@xyxandwxx/api-gateway';
import { User } from '@lucide/vue';
import { formatTime } from '../../../utils/index.js';

// ==================== 常量 ====================

// A2UI 事件名称集合
const A2UI_EVENT_NAMES = new Set<string>([
  SpecialEventNames.A2UI_CREATE_SURFACE,
  SpecialEventNames.A2UI_UPDATE_COMPONENTS,
  SpecialEventNames.A2UI_UPDATE_DATA,
  SpecialEventNames.A2UI_DELETE_SURFACE
]);

// 默认每页加载数量
const DEFAULT_PAGE_SIZE = 5;

// ==================== 类型定义 ====================

/** 时间线条目类型 */
interface TimelineItem {
  /** 唯一标识符 */
  id: string;
  type: 'user' | 'a2ui';
  timestamp: number;
  /** 用户消息（仅 type=user 时有值） */
  userMessage?: HistoryMessage;
  /** A2UI 事件数据列表（仅 type=a2ui 时有值） */
  a2uiEvents?: A2UIMessage[];
  /** 对应的工具调用分组 */
  group?: ToolCallGroup;
}

// ==================== Props ====================

export interface Props {
  /** 主题：dark（默认）/ light */
  theme?: 'dark' | 'light';
}

const props = withDefaults(defineProps<Props>(), {
  theme: 'dark',
});

// ==================== 状态 ====================

const chatStore = useChatStore();

// 时间线条目列表
const timelineItems = ref<TimelineItem[]>([]);

// 加载状态
const isLoading = ref(false);
const isLoadingMore = ref(false);
const hasMore = ref(true);

// 分页状态（从最新往旧）
const pageIndex = ref(0);
let currentA2UIProcessor : undefined | MessageProcessor<LitComponentApi>  = undefined;
let currentSurfaceId : string | undefined = undefined;

// 初始化新的 A2UI 处理器
function initNewA2uiProcessor(sufaceId : string) {
  currentA2UIProcessor = new MessageProcessor([basicCatalog]);
  currentSurfaceId = sufaceId;
  currentA2UIProcessor.onSurfaceCreated((surface) => {
     // 动态绑定当前的最的消息块动态生成的 suface 元素
  });
  // 主动创建默认的 surface
  currentA2UIProcessor.processMessages([
    {
      version: 'v0.9',
      createSurface: {
        surfaceId: currentSurfaceId!!,
        catalogId: basicCatalog.id,
      }
    },
  ]);
}


// 渲染 A2UI 事件
function renderA2UI(type : 'component' | 'data', item : A2UIUpdateComponentsEvent | A2UIUpdateDataModelEvent | undefined) {
  if(!item || !currentA2UIProcessor) return;
  const message = (type === 'component' ? {
    version: 'v0.9',
    updateComponents: item,
  } : {
    version: 'v0.9',
    updateDataModel: item,
  }) as A2uiMessage;
  currentA2UIProcessor.processMessages([message]);
}

const cacheItems : Array<{
  type: 'component' | 'data';
  data : A2UIUpdateComponentsEvent | A2UIUpdateDataModelEvent;
}> = [];
// 追加时间线条目
async function appendTimeLine(item: TimelineItem) {
  if(item.type == 'user') {
    timelineItems.value.push(item);
    cacheItems.splice(0, cacheItems.length);
    initNewA2uiProcessor(item.id);
  } else {
    // 处理 A2UI 事件
    for (const event of item.a2uiEvents || []) {
      if(event.updateComponents) {
        // 处理组件更新事件
        cacheItems.push({
          type: 'component',
          data: event.updateComponents,
        });
        renderA2UI('component', event.updateComponents);
        if(cacheItems.length > 1)
          renderA2UI('data', cacheItems[0].data);
      } else if(event.updateDataModel) {
        // 处理数据更新事件
        cacheItems.push({
          type: 'data',
          data: event.updateDataModel,
        });
        if(cacheItems.length > 0)
          renderA2UI('data', event.updateDataModel);
      } else
        continue;
    }
  }
}


// 加载会话历史消息
async function loadSessionHistory() {
  const resTools = await messagesApi.getToolCalls(chatStore.sessionId, {
    toolNames: [...A2UI_EVENT_NAMES],
    isLike: false,
    pageIndex: pageIndex.value,
    pageSize: DEFAULT_PAGE_SIZE,
  })


}


onMounted(() => {
  
});


// ==================== 暴露方法 ====================

defineExpose({

});
</script>

<template>
  <div 
    ref="listEl" 
    :class="['a2ui-message-list', theme === 'light' ? 'a2ui-theme-light' : '']"
    
  >
    <!-- 加载更多提示 -->
    <div v-if="isLoadingMore" class="a2ui-loading-more">
      <span>加载更多...</span>
    </div>
    <div v-else-if="hasMore && timelineItems.length > 0" class="a2ui-load-more-hint">
      <span>滚动加载更多</span>
    </div>

    <!-- 加载中 -->
    <div v-if="isLoading" class="a2ui-loading">
      <span>加载中...</span>
    </div>

    <!-- 时间线条目 -->
    <template v-else>
      <div 
        v-for="(item, index) in timelineItems" 
        :key="`${item.type}-${item.timestamp}-${index}`"
        class="a2ui-timeline-item"
      >
        <!-- 用户消息 -->
        <div v-if="item.type === 'user'" class="a2ui-user-block">
          <div class="a2ui-body-row a2ui-body-row--user">
            <div class="a2ui-user-bubble">
              <div class="a2ui-user-text">{{ item.userMessage?.content }}</div>
              <div class="a2ui-user-time">{{ formatTime(item.timestamp) }}</div>
            </div>
            <div class="a2ui-user-avatar">
              <User :size="14" />
            </div>
          </div>
        </div>

        <!-- A2UI 界面 -->
        <div v-else-if="item.type === 'a2ui'" class="a2ui-surface-wrapper">
          <a2ui-surface :data-timestamp="item.timestamp" />
        </div>
      </div>

      <!-- 空状态 -->
      <div v-if="timelineItems.length === 0 && !isLoading" class="a2ui-empty">
        <span>暂无消息</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
/* 暗色主题（默认） */
.a2ui-message-list {
  --a2ui-bg: #0E1117;
  --a2ui-text: #c9d1d9;
  --a2ui-text-secondary: #8b949e;
  --a2ui-border: #30363d;
  --a2ui-user-bg: #1c2333;
  --a2ui-user-border: #2d3548;
  --a2ui-user-avatar-bg: #2d3548;
  --a2ui-user-avatar-border: #3d4a5c;
  --a2ui-user-avatar-color: #8b949e;
  --a2ui-user-time: #6b7280;
  --a2ui-surface-bg: #0d1117;
  --a2ui-scroll-shadow: rgba(0, 0, 0, 0.2);
}

/* 亮色主题 */
.a2ui-message-list.a2ui-theme-light {
  --a2ui-bg: #ffffff;
  --a2ui-text: #1f2937;
  --a2ui-text-secondary: #6b7280;
  --a2ui-border: #e5e7eb;
  --a2ui-user-bg: #eff6ff;
  --a2ui-user-border: #bfdbfe;
  --a2ui-user-avatar-bg: #dbeafe;
  --a2ui-user-avatar-border: #93c5fd;
  --a2ui-user-avatar-color: #3b82f6;
  --a2ui-user-time: #9ca3af;
  --a2ui-surface-bg: #ffffff;
  --a2ui-scroll-shadow: rgba(0, 0, 0, 0.05);
}

.a2ui-message-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background-color: var(--a2ui-bg);
  color: var(--a2ui-text);
  padding: 16px 0;
}

/* 加载状态 */
.a2ui-loading,
.a2ui-loading-more,
.a2ui-load-more-hint,
.a2ui-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  color: var(--a2ui-text-secondary);
  font-size: 14px;
}

.a2ui-loading-more {
  position: sticky;
  top: 0;
  z-index: 10;
  background-color: var(--a2ui-bg);
}

/* 时间线条目 */
.a2ui-timeline-item {
  padding: 0 16px;
  margin-bottom: 4px;
}

/* ==================== 用户消息块 ==================== */
.a2ui-user-block {
  margin-bottom: 4px;
}

.a2ui-body-row--user {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 12px;
  padding-left: 80px;
}

.a2ui-user-avatar {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  margin-top: 4px;
  border-radius: 4px;
  background-color: var(--a2ui-user-avatar-bg);
  border: 1px solid var(--a2ui-user-avatar-border);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--a2ui-user-avatar-color);
  box-shadow: 0 1px 2px var(--a2ui-scroll-shadow);
}

.a2ui-user-bubble {
  background-color: var(--a2ui-user-bg);
  border: 1px solid var(--a2ui-user-border);
  border-radius: 12px;
  border-top-right-radius: 4px;
  padding: 28px 14px 14px 14px;
  box-shadow: 0 1px 2px var(--a2ui-scroll-shadow);
  position: relative;
  min-width: 150px;
}

.a2ui-user-text {
  font-size: 13px;
  color: var(--a2ui-text);
  line-height: 1.6;
  white-space: pre-wrap;
}

.a2ui-user-time {
  position: absolute;
  right: 12px;
  top: 8px;
  font-size: 10px;
  color: var(--a2ui-user-time);
  font-family: 'SF Mono', 'Fira Code', monospace;
}

/* A2UI Surface 包装器 */
.a2ui-surface-wrapper {
  background-color: var(--a2ui-surface-bg);
  border: 1px solid var(--a2ui-border);
  border-radius: 12px;
  overflow: hidden;
  min-height: 100px;
}
</style>
