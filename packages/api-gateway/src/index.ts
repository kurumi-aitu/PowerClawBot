// Client
export {
    setApiInstance,
    getApiInstance,
    createStandardInstance,
    type ApiResponse
} from './client.js';

// Types
export type {
    Agent,
    CallUsageData,
    SessionOverview,
    HistoryMessage
} from './types/gateway.js';

export type {
    User,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    RegisterResponse,
    RefreshTokenRequest,
    RefreshTokenResponse,
    TenantLoginRequest,
    UserListItem,
    UpdateUserAgentRequest
} from './types/users.js';

export type {
    MessagesResponse
} from './types/messages.js';

export type {
    UploadFileResult
} from './api/upload.js';

export type {
    McpService
} from './api/mcps.js';

export type {
    IssueBoardSummary,
    IssueBoardDetail
} from './api/issues.js';

// API Modules
export {
    usersApi,
    agentsApi,
    agentGroupsApi,
    configApi,
    knowledgeApi,
    modelsApi,
    skillsApi,
    toolsApi,
    sessionApi,
    messagesApi,
    uploadApi,
    workspaceApi,
    mcpsApi,
    issuesApi,
    tasksApi,
} from './api/index.js';

export type {
    FileItem
} from './api/workspace.js';

// Config
export {
    setWebSocketConfig,
    getWebSocketConfig,
    type WebSocketConfig
} from './config/websocket.js';

// Utils
export {
    setNotifyHandler,
    getNotifyHandler,
    notify,
    type NotifyHandler,
    type NotifyType
} from './utils/notify.js';
