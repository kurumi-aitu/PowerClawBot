<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { useChatStore } from '../../../stores/chat.js';
import { basicCatalog } from '@a2ui/lit/v0_9';
// @ts-ignore - MessageProcessor 类型定义问题
import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { SpecialEventNames, type SpecialEventData, type A2UIMessage } from '../../../constants/events.js';
import { messagesApi } from '@xyxandwxx/api-gateway/api';
import type { ToolCallGroup, HistoryMessage } from '@xyxandwxx/agent-chat';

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

// Surface 元素引用
const surfaceEl = ref<HTMLElement | null>(null);
const listEl = ref<HTMLElement | null>(null);

// A2UI 处理器（每个分组独立的处理器）
const processors = new Map();

// ==================== 初始化 ====================

/**
 * 获取或创建指定分组的处理器
 */
const getProcessor = (groupId: string) => {
  if (!processors.has(groupId)) {
    const proc = new MessageProcessor([basicCatalog]);
    processors.set(groupId, proc);
  }
  return processors.get(groupId)!;
};

// ==================== 数据加载 ====================

/**
 * 加载最新的 A2UI 工具调用数据
 */
const loadLatest = async () => {
  const sessionId = chatStore.sessionId;
  if (!sessionId) {
    console.warn('[A2UI-Messages] Cannot load: sessionId is empty');
    return;
  }

  isLoading.value = true;
  pageIndex.value = 0;

  try {
    const result = await messagesApi.getToolCalls(sessionId, {
      toolName: SpecialEventNames.A2UI_CREATE_SURFACE, // 只获取包含 createSurface 的工具调用
      isLike: true,
      pageSize: DEFAULT_PAGE_SIZE,
      pageIndex: 0
    });

    if (result.success && result.data) {
      const { groups, pagination } = result.data;
      
      // 将分组转换为时间线条目
      timelineItems.value = buildTimelineItems(groups);
      hasMore.value = pagination.hasMore;
      pageIndex.value = 1;

      // 处理 A2UI 事件恢复
      await restoreA2UIState(groups);
    }
  } catch (error) {
    console.error('[A2UI-Messages] Failed to load latest:', error);
  } finally {
    isLoading.value = false;
  }
};

/**
 * 加载更多历史数据
 */
const loadMore = async () => {
  const sessionId = chatStore.sessionId;
  if (!sessionId || isLoadingMore.value || !hasMore.value) {
    return;
  }

  isLoadingMore.value = true;

  try {
    const result = await messagesApi.getToolCalls(sessionId, {
      toolName: SpecialEventNames.A2UI_CREATE_SURFACE,
      isLike: true,
      pageSize: DEFAULT_PAGE_SIZE,
      pageIndex: pageIndex.value
    });

    if (result.success && result.data) {
      const { groups, pagination } = result.data;
      
      // 将新数据添加到列表前面（因为是更早的数据）
      const newItems = buildTimelineItems(groups);
      timelineItems.value = [...newItems, ...timelineItems.value];
      
      hasMore.value = pagination.hasMore;
      pageIndex.value++;

      // 处理 A2UI 事件恢复
      await restoreA2UIState(groups);
    }
  } catch (error) {
    console.error('[A2UI-Messages] Failed to load more:', error);
  } finally {
    isLoadingMore.value = false;
  }
};

/**
 * 构建时间线条目
 */
const buildTimelineItems = (groups: ToolCallGroup[]): TimelineItem[] => {
  const items: TimelineItem[] = [];

  for (const group of groups) {
    // 添加用户消息
    if (group.userMessage) {
      items.push({
        type: 'user',
        timestamp: group.userMessage.timestamp,
        userMessage: group.userMessage
      });
    }

    // 提取 A2UI 事件
    const a2uiEvents = extractA2UIEvents(group.toolMessages);
    if (a2uiEvents.length > 0) {
      items.push({
        type: 'a2ui',
        timestamp: group.toolMessages[0]?.timestamp || group.userMessage?.timestamp || 0,
        a2uiEvents,
        group
      });
    }
  }

  // 按时间戳排序
  items.sort((a, b) => a.timestamp - b.timestamp);
  return items;
};

/**
 * 从工具调用消息中提取 A2UI 事件
 */
const extractA2UIEvents = (toolMessages: HistoryMessage[]): A2UIMessage[] => {
  const events: A2UIMessage[] = [];

  for (const msg of toolMessages) {
    if (msg.toolCalls) {
      for (const tc of msg.toolCalls) {
        // 解析工具参数中的 A2UI 消息
        try {
          const args = JSON.parse(tc.args || '{}');
          // 检查是否包含 A2UI 消息结构
          if (args.version && (args.createSurface || args.updateComponents || args.updateDataModel || args.deleteSurface)) {
            events.push(args as A2UIMessage);
          }
        } catch {
          // 解析失败，跳过
        }
      }
    }
  }

  return events;
};

/**
 * 恢复 A2UI 状态
 */
const restoreA2UIState = async (groups: ToolCallGroup[]) => {
  for (const group of groups) {
    const a2uiEvents = extractA2UIEvents(group.toolMessages);
    for (const event of a2uiEvents) {
      handleA2UIEvent(event);
    }
  }
};

// ==================== A2UI 事件处理 ====================

/**
 * 处理 A2UI 事件
 */
const handleA2UIEvent = (data: A2UIMessage) => {
  // 处理事件数据，确保使用当前静态 surfaceId
  const processed = { ...data };
  const surfaceId = 'main';

  if (processed.updateComponents) {
    processed.updateComponents = { ...processed.updateComponents, surfaceId };
  }

  if (processed.updateDataModel) {
    processed.updateDataModel = { ...processed.updateDataModel, surfaceId };
  }

  // 处理事件
  const processor = getProcessor('main');
  processor.processMessages([processed] as any);
};

// ==================== 滚动处理 ====================

/**
 * 处理滚动事件，检测是否需要加载更多
 */
const handleScroll = () => {
  const list = listEl.value;
  if (!list || isLoadingMore.value || !hasMore.value) {
    return;
  }

  // 检测是否滚动到顶部附近（50px 以内）
  if (list.scrollTop < 50) {
    loadMore();
  }
};

// ==================== 生命周期 ====================

let unsubscribeSpecialEvent: (() => void) | null = null;

onMounted(async () => {
  // 监听特殊事件
  unsubscribeSpecialEvent = chatStore.onSpecialEvent((event: SpecialEventData) => {
    if (A2UI_EVENT_NAMES.has(event.name)) {
      handleA2UIEvent(event.data);
    }
  });

  // 加载最新数据
  await loadLatest();
});

onUnmounted(() => {
  // 清理事件回调
  if (unsubscribeSpecialEvent) {
    unsubscribeSpecialEvent();
  }

  // 清理处理器
  processors.clear();
});

// ==================== 暴露方法 ====================

defineExpose({
  loadLatest,
  loadMore,
  handleA2UIEvent
});
</script>

<template>
  <div 
    ref="listEl" 
    :class="['a2ui-message-list', theme === 'light' ? 'a2ui-theme-light' : '']"
    @scroll="handleScroll"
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
        <div v-if="item.type === 'user'" class="a2ui-user-message">
          <div class="a2ui-user-message__content">
            {{ item.userMessage?.content }}
          </div>
          <div class="a2ui-user-message__time">
            {{ new Date(item.timestamp).toLocaleTimeString() }}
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
  --a2ui-user-bg: #1a1a2e;
  --a2ui-surface-bg: #0d1117;
}

/* 亮色主题 */
.a2ui-message-list.a2ui-theme-light {
  --a2ui-bg: #ffffff;
  --a2ui-text: #1f2937;
  --a2ui-text-secondary: #6b7280;
  --a2ui-border: #e5e7eb;
  --a2ui-user-bg: #f3f4f6;
  --a2ui-surface-bg: #ffffff;
}

.a2ui-message-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background-color: var(--a2ui-bg);
  color: var(--a2ui-text);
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
  padding: 8px 16px;
}

/* 用户消息 */
.a2ui-user-message {
  background-color: var(--a2ui-user-bg);
  border-radius: 12px;
  padding: 12px 16px;
  max-width: 80%;
  margin-left: auto;
}

.a2ui-user-message__content {
  font-size: 14px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.a2ui-user-message__time {
  font-size: 11px;
  color: var(--a2ui-text-secondary);
  margin-top: 4px;
  text-align: right;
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
