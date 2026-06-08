// Agent Chat UI 组件库入口

// 导出组件
export { AgentAvatar, InputArea, MessageBubble, MessageList, SampleMessageList, TokensBar } from './components/index.js';

// 导出布局组件
export { default as TimelineChatLayout } from './layout/TimelineChatLayout.vue';
export { default as SampleChatLayout } from './layout/SampleChatLayout.vue';

// 导出全局配置
export { initAgentChatConfig, getTokenStorageConfig, setAccessToken, clearAccessToken, setRefreshToken, clearRefreshToken, getApiInstance } from './config.js';
export type { AgentChatConfig, ApiConfig } from './config.js';

// 导出 Store
export { useChatStore, useUserStore } from './stores/index.js';
