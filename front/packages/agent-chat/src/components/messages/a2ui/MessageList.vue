<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue';
import { useChatStore } from '../../../stores/chat.js';
import { useUserStore } from '../../../stores/user.js';
import { basicCatalog } from '@a2ui/lit/v0_9';
// @ts-ignore - MessageProcessor 类型定义问题
import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { SpecialEventNames, type SpecialEventData, type A2UIMessage } from '../../../constants/events.js';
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
const userStore = useUserStore();

// 时间线条目列表
const timelineItems = ref<TimelineItem[]>([]);

// 加载状态
const isLoading = ref(false);
const isLoadingMore = ref(false);
const hasMore = ref(true);

// 分页状态（从最新往旧）
const pageIndex = ref(0);

// 用户显示名称
const userDisplayName = computed(() => {
  const name = userStore.user?.username || '';
  return name.length > 2 ? name.slice(-2) : name;
});

// Surface 元素引用
const surfaceEl = ref<HTMLElement | null>(null);
const listEl = ref<HTMLElement | null>(null);

// A2UI 处理器（每个分组独立的处理器）
const processors = new Map();

// ==================== 事件缓存机制 ====================

/**
 * 待处理的 A2UI 事件缓存
 * 用于处理 UPDATE_COMPONENTS 和 UPDATE_DATA 的顺序问题
 */
interface PendingA2UIState {
  /** 是否已收到 components */
  hasComponents: boolean;
  /** 是否已收到 data */
  hasData: boolean;
  /** 缓存的 components 事件 */
  componentsEvent: A2UIMessage | null;
  /** 缓存的 data 事件 */
  dataEvent: A2UIMessage | null;
}

// 当前待处理状态
const pendingState: PendingA2UIState = {
  hasComponents: false,
  hasData: false,
  componentsEvent: null,
  dataEvent: null
};

/**
 * 重置待处理缓存（用户发送新消息时调用）
 */
const resetPendingCache = () => {
  pendingState.hasComponents = false;
  pendingState.hasData = false;
  pendingState.componentsEvent = null;
  pendingState.dataEvent = null;
};

/**
 * 处理 A2UI 事件（带顺序保证）
 * - 如果两个事件都收到，直接渲染
 * - 如果先收到 UPDATE_COMPONENTS，先渲染控件，等收到 UPDATE_DATA 再更新数据
 * - 如果先收到 UPDATE_DATA，缓存起来，等收到 UPDATE_COMPONENTS 后一起渲染
 */
const handleA2UIEventWithOrder = (data: A2UIMessage) => {
  // 判断事件类型
  const isComponents = !!data.updateComponents;
  const isData = !!data.updateDataModel;

  if (isComponents) {
    // 收到 components 事件
    pendingState.hasComponents = true;
    pendingState.componentsEvent = data;

    // 先渲染 components
    handleA2UIEvent(data);

    // 如果之前已经收到了 data，现在一起更新
    if (pendingState.hasData && pendingState.dataEvent) {
      handleA2UIEvent(pendingState.dataEvent);
      // 清理缓存
      pendingState.dataEvent = null;
    }
  } else if (isData) {
    // 收到 data 事件
    pendingState.hasData = true;
    pendingState.dataEvent = data;

    // 如果已经收到了 components，直接更新数据
    if (pendingState.hasComponents) {
      handleA2UIEvent(data);
      pendingState.dataEvent = null;
    }
    // 否则缓存起来，等收到 components 后一起渲染
  } else {
    // 其他事件（createSurface, deleteSurface）直接处理
    handleA2UIEvent(data);
  }
};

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
      toolNames: Array.from(A2UI_EVENT_NAMES), // 获取所有 A2UI 相关的工具调用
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
      toolNames: Array.from(A2UI_EVENT_NAMES),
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
    const a2uiEvents = extractA2UIEvents(group.toolCalls);
    if (a2uiEvents.length > 0) {
      items.push({
        type: 'a2ui',
        timestamp: group.toolCalls[0]?.timestamp || group.userMessage?.timestamp || 0,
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
 * 从工具调用信息中提取 A2UI 事件（用于历史数据恢复）
 * 
 * 历史数据格式：toolCalls 中存储的是工具参数，需要根据 toolName 构建 A2UI 消息
 * 例如：
 * {
 *   toolName: "updateComponents",
 *   args: "{\"surfaceId\": \"main\", \"components\": [...]}"
 * }
 * 
 * 需要转换为：
 * {
 *   version: "v0.9",
 *   updateComponents: { surfaceId: "main", components: [...] }
 * }
 */
const extractA2UIEvents = (toolCalls: ToolCallInfo[]): A2UIMessage[] => {
  const events: A2UIMessage[] = [];
  let hasCreateSurface = false;

  for (const tc of toolCalls) {
    // 解析工具参数
    try {
      const args = JSON.parse(tc.args || '{}');
      
      // 根据 toolName 构建 A2UI 消息
      if (tc.toolName === 'createSurface' && args.surfaceId) {
        hasCreateSurface = true;
        events.push({
          version: 'v0.9',
          createSurface: {
            surfaceId: args.surfaceId,
            catalogId: args.catalogId || 'https://a2ui.org/specification/v0_9/basic_catalog.json'
          }
        });
      } else if (tc.toolName === 'updateComponents' && args.surfaceId && args.components) {
        events.push({
          version: 'v0.9',
          updateComponents: {
            surfaceId: args.surfaceId,
            components: args.components
          }
        });
      } else if (tc.toolName === 'updateDataModel' && args.surfaceId) {
        events.push({
          version: 'v0.9',
          updateDataModel: {
            surfaceId: args.surfaceId,
            path: args.path || '/',
            value: args.value
          }
        });
      } else if (tc.toolName === 'deleteSurface' && args.surfaceId) {
        events.push({
          version: 'v0.9',
          deleteSurface: {
            surfaceId: args.surfaceId
          }
        });
      }
    } catch {
      // 解析失败，跳过
    }
  }

  // 如果没有 createSurface 事件，但在 updateComponents 或 updateDataModel 中使用了 surfaceId
  // 则在最前面添加一个 createSurface 事件
  if (!hasCreateSurface && events.length > 0) {
    // 查找第一个使用的 surfaceId
    let surfaceId = 'main';
    for (const event of events) {
      if (event.updateComponents?.surfaceId) {
        surfaceId = event.updateComponents.surfaceId;
        break;
      }
      if (event.updateDataModel?.surfaceId) {
        surfaceId = event.updateDataModel.surfaceId;
        break;
      }
    }
    // 在最前面添加 createSurface
    events.unshift({
      version: 'v0.9',
      createSurface: {
        surfaceId,
        catalogId: 'https://a2ui.org/specification/v0_9/basic_catalog.json'
      }
    });
  }

  // 排序：确保 createSurface 在最前面，updateComponents 在 updateDataModel 前面
  events.sort((a, b) => {
    const getOrder = (event: A2UIMessage): number => {
      if (event.createSurface) return 0;
      if (event.updateComponents) return 1;
      if (event.updateDataModel) return 2;
      if (event.deleteSurface) return 3;
      return 4;
    };
    return getOrder(a) - getOrder(b);
  });

  return events;
};

/**
 * 恢复 A2UI 状态（从历史数据）
 * 遍历所有工具调用分组，提取 A2UI 事件并处理
 */
const restoreA2UIState = async (groups: ToolCallGroup[]) => {
  for (const group of groups) {
    // 从历史工具调用数据中提取 A2UI 事件
    const a2uiEvents = extractA2UIEvents(group.toolCalls);
    for (const event of a2uiEvents) {
      // 使用同一个 handleA2UIEvent 处理，因为 extractA2UIEvents 已经转换为正确格式
      handleA2UIEvent(event);
    }
  }
};

// ==================== A2UI 事件处理 ====================

/**
 * 处理 A2UI 事件（用于实时事件接收）
 * 
 * 实时事件格式：已经是完整的 A2UI 消息，包含 version 字段
 * 例如：
 * {
 *   version: "v0.9",
 *   updateComponents: { surfaceId: "main", components: [...] }
 * }
 * 
 * 与历史数据的区别：
 * - 历史数据需要通过 extractA2UIEvents 从 toolCalls.args 构建
 * - 实时事件直接来自 WebSocket 的 specialEvent，已经是完整格式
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
let unsubscribeSessionSwitch: (() => void) | null = null;
// 当前活跃的 A2UI 条目索引
let activeA2UIItemIndex = -1;

/**
 * 添加用户消息到时间线
 */
const addUserMessage = (message: HistoryMessage) => {
  timelineItems.value.push({
    type: 'user',
    timestamp: message.timestamp,
    userMessage: message
  });
  // 重置 A2UI 条目索引（新用户消息后会有新的 A2UI）
  activeA2UIItemIndex = -1;
};

/**
 * 添加或获取当前 A2UI 界面条目
 */
const getOrCreateA2UITimelineItem = (): number => {
  // 如果已有活跃的 A2UI 条目，返回其索引
  if (activeA2UIItemIndex >= 0 && activeA2UIItemIndex < timelineItems.value.length) {
    return activeA2UIItemIndex;
  }
  
  // 创建新的 A2UI 条目
  const newIndex = timelineItems.value.length;
  timelineItems.value.push({
    type: 'a2ui',
    timestamp: Date.now()
  });
  activeA2UIItemIndex = newIndex;
  return newIndex;
};

// 监听用户消息变化（用于从历史加载的情况）
watch(
  () => {
    const messages = chatStore.messages;
    const userMessages: HistoryMessage[] = [];
    for (const agent in messages) {
      for (const msg of messages[agent]) {
        if (msg.role === 'user') {
          userMessages.push(msg);
        }
      }
    }
    return userMessages.length;
  },
  (newCount, oldCount) => {
    // 只处理历史加载的情况（消息数量突然增加）
    if (newCount > oldCount && oldCount === 0) {
      // 从历史加载的消息已经在 loadLatest 中处理
    }
  }
);

onMounted(async () => {
  // 监听特殊事件
  unsubscribeSpecialEvent = chatStore.onSpecialEvent((event: SpecialEventData) => {
    if (A2UI_EVENT_NAMES.has(event.name)) {
      // 使用带顺序保证的事件处理
      handleA2UIEventWithOrder(event.data);
      // 确保有 A2UI 时间线条目
      getOrCreateA2UITimelineItem();
    }
  });

  // 监听会话切换事件
  unsubscribeSessionSwitch = chatStore.onSessionSwitch(async (newSessionId) => {
    console.log('[A2UI-Messages] Session switched, reloading for:', newSessionId);
    // 清空当前数据
    timelineItems.value = [];
    activeA2UIItemIndex = -1;
    resetPendingCache();
    // 重新加载新会话的数据
    await loadLatest();
  });

  // 加载最新数据
  await loadLatest();
});

onUnmounted(() => {
  // 清理事件回调
  if (unsubscribeSpecialEvent) {
    unsubscribeSpecialEvent();
  }
  if (unsubscribeSessionSwitch) {
    unsubscribeSessionSwitch();
  }

  // 清理处理器
  processors.clear();
});

// ==================== 暴露方法 ====================

defineExpose({
  loadLatest,
  loadMore,
  handleA2UIEvent,
  resetPendingCache,
  addUserMessage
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
