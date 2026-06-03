// Agent Chat UI 组件库入口

// 导出组件
export { AgentAvatar, InputArea, MessageBubble, MessageList } from './components/index.js';

// 导出布局组件
export { default as AgentChatLayout } from './layout/AgentChatLayout.vue';

// 导出全局配置
export { initAgentChatConfig } from './config.js';
export type { AgentChatConfig } from './config.js';
