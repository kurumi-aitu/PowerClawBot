// API 模块统一导出
// axios 实例已在 App.vue 中创建并注入到 agent-chat 模块

// 从 agent-chat 重新导出所有 API 模块和类型
export {
    type ApiResponse,
    usersApi,
    agentsApi,
    agentGroupsApi,
    configApi,
    modelsApi,
    skillsApi,
    toolsApi,
    sessionApi,
    messagesApi,
    uploadApi,
    workspaceApi,
    mcpsApi,
    tasksApi,
    userEnvsApi,
    logsApi,
    type McpService,
    type LogStreamOptions,
    type LogStreamController,
    type LogBuffer,
    type ImportProgress,
    type ExportResult,
    type ImportResult,
    type ConflictReport,
    type ResourceConflict
} from '@xyxandwxx/agent-chat';

// 重新导出数据类型
export type {
    Agent,
    CallUsageData,
    SessionOverview,
    HistoryMessage,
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
    MessagesResponse,
    UploadFileResult,
    UserEnvs,
    ChangePasswordRequest
} from '@xyxandwxx/agent-chat';
