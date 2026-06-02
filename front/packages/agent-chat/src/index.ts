// Agent Chat UI 组件库入口

// 导出所有组件
export * from './components/index.js';

// 导出所有 Store
export * from './stores/index.js';

// 导出类型定义
export type { Agent, HistoryMessage, SessionOverview } from '@xyxandwxx/api-gateway';
export type { DocumentInfo, UserMessage, RunAgentInfo } from '@xyxandwxx/api-gateway';
export type { AgentGroup } from '@xyxandwxx/api-gateway';
export { MessageRole, RunAgentType } from '@xyxandwxx/api-gateway';
