// Agent Chat UI 组件库入口

// 导出组件
export { AgentAvatar } from './components/index.js';
export { InputArea } from './components/index.js';
export { MessageList } from './components/index.js';

// 导出布局组件
export { default as AgentChatLayout } from './layout/AgentChatLayout.vue';

// 导出 Store
export { useChatStore } from './stores/index.js';
export { useUserStore } from './stores/index.js';

// 导出配置相关
export {
  initAgentChatConfig,
  getAgentChatConfig,
  getTokenStorageConfig,
  getApiConfig,
  getWebSocketConfig,
  getApiInstance
} from './config.js';
export type {
  AgentChatConfig,
  TokenStorageConfig,
  ApiConfig,
  WebSocketConfig
} from './config.js';

// 导出类型定义（从 api-gateway 重导出）
export type { Agent, HistoryMessage, SessionOverview } from '@xyxandwxx/api-gateway';
export type { DocumentInfo, AgentGroup } from '@xyxandwxx/api-gateway';
export { MessageRole } from '@xyxandwxx/api-gateway';
