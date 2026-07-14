// Agent Chat UI 组件库入口

export type {
  ExtraAgentData
} from './datastructs/index.js';

// 导出组件
export { AgentAvatar, InputArea, MessageBubble, MessageList, SampleMessageList, TokensBar } from './components/index.js';

// 导出 A2UI 组件
export { default as A2UIMessageList } from './components/messages/a2ui/MessageList.vue';

// 导出布局组件
export { default as TimelineChatLayout } from './layout/TimelineChatLayout.vue';
export { default as SampleChatLayout } from './layout/SampleChatLayout.vue';
export { default as RapTimelineChatLayout } from './layout/RapTimelineChatLayout.vue';
export { default as A2UIChatLayout } from './layout/A2UIChatLayout.vue';

// 导出全局配置
export { initAgentChatConfig, getTokenStorageConfig, setToken, clearToken, getToken } from './config.js';
export type { AgentChatConfig, ApiConfig, TokenStorageConfig } from './config.js';

// 导出 Store
export { useChatStore, useUserStore } from './stores/index.js';

// 导出工具函数
export { formatTime, formatTimeShort, sleep, renderMarkdown } from './utils/index.js';

// 重新导出 @xyxandwxx/api-gateway 的所有导出
export {
  // Client
  setApiInstance,
  getApiInstance,
  createStandardInstance,
  type ApiResponse,

  // SSE Client
  SSEClient,
  setSSEClient,
  getSSEClient,
  type SSERequestConfig,
  type SSEEventHandlers,
  type SSERequestInterceptor,
  type SSEResponseInterceptor,
  type SSEConnection,

  // API Modules
  usersApi,
  agentsApi,
  agentGroupsApi,
  configApi,
  modelsApi,
  type ImportProgress,
  type ExportResult,
  type ImportResult,
  type ConflictReport,
  type ResourceConflict,
  skillsApi,
  toolsApi,
  sessionApi,
  messagesApi,
  uploadApi,
  workspaceApi,
  mcpsApi,
  issuesApi,
  tasksApi,
  knowledgeApi,
  userEnvsApi,

  // Config
  setWebSocketConfig,
  getWebSocketConfig,
  type WebSocketConfig,

  // Utils
  setNotifyHandler,
  getNotifyHandler,
  notify,
  type NotifyHandler,
  type NotifyType,

  // Enums
  MessageRole,
  LogLevel,
  PreCallFunctionStatus,
  WorkflowState,
  ChannelMessageType,
  WorkflowAction,
  RunAgentType,
  MessageRunChannelType,
  MessageFromChannelType,
  TaskType,
  ToolsLibraryType,
  MCPTransportType,
  ContextCompactStrategy,

  // Message classes
  BaseMessage,
  TimerMessage,
  AssistantMessage,
  UserMessage,
  AskAgentMessage,
  ToolResultMessage,
  AskUserMessage,
  UserAnswer,
  CommandMessage,
  ErrorMessage,
  OptionMessage,
  createWorkflowStackMessage,
  pushToWorkflowStackMessage,

  // Utility classes
  CallUsage,
  defaultContextCompactStrategyConfig,
  defaultToolCallConfig,
  defaultChatSettings,
  logsApi,
  type LogStreamOptions, type LogStreamController, type LogBuffer
} from '@xyxandwxx/api-gateway';

// 重新导出 @xyxandwxx/api-gateway 的类型
export type {
  // Gateway types
  Agent,
  CallUsageData,
  SessionOverview,
  HistoryMessage,
  CreateSessionResponse,
  KnowledgeQueryResponse,

  // User types
  User,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
  RefreshTokenRequest,
  RefreshTokenResponse,
  TenantLoginRequest,
  UserListItem,
  UpdateUserAgentRequest,
  ChangePasswordRequest,

  // Message types
  MessagesResponse,
  ToolCallGroup,
  ToolCallGroupsResponse,
  ToolCallInfo,

  // Upload types
  UploadFileResult,

  // MCP types
  McpService,

  // Issue types
  IssueBoardSummary,
  IssueBoardDetail,

  // Knowledge types
  KnowledgeGroup,
  ListKnowledgeGroupsResponse,

  // User Envs types
  UserEnvs,

  // Workspace types
  FileItem,

  // Common message types
  CallFunction,
  TokensUsage,
  DocumentInfo,
  RunAgentInfo,
  MessageSession,
  AgentOrGroupSessionMessage,
  IIssueBoardSessionMessage,
  UserAnswerSessionMessage,
  IssureBoardStack,
  WorkflowStackMessage,
  WorkflowActionRunUserMessage,
  WorkflowActionRunAgentMessage,
  WorkflowActionRunAskUserMessage,
  WorkflowActionMessageDataType,
  IWorkflowStack,
  MessageConsumePosition,
  ChannelStartEventData,
  OnceDoneEventData,
  AssistantMessageEventData,
  ErrorEventData,
  DoneEventData,
  ToolCallBeforeEventData,
  ToolCallSuccessEventData,
  ToolCallFailedEventData,
  AskAgentMessageEventData,
  UserAnswerEventData,
  IssueBoardRelpyMessageEventData,
  UpdateAgentTokensEventData,
  ThinkingMessageEventData,
  ThinkingDoneEventData,
  ChannelMessageDataType,
  ChannelMessageEvent,

  // Common interface types
  ModelAbility,
  ModelInfo,
  UseModelContext,
  RuntimeInfo,
  IAgent,
  AgentGroup,
  ISkill,
  IParamInfo,
  AgentUseModel,
  ToolCallContext,
  WorkflowContextHistoryHeader,
  IToolsLibrary,
  ITools,
  ITask,
  ITaskResult,
  IIssueBoard,
  IUser,
  IJwtPayload,
  ITokenResponse,
  KnowledgeRagConfig,
  PowerClawRagServer,
  ContextCompactStrategyConfig,
  ToolCallConfig,
  ChatSettings,
  MCPClientConfig,
  IPowerClawConfig,
  AskUserData,
  IAgentBuildMessageContext,
  IUserWorkflowSessionContext,
  UserTable,
} from '@xyxandwxx/api-gateway';
