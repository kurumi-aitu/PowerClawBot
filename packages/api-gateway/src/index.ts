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
    LongTermMemory
} from '@xyxandwxx/common';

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
    memoryApi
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
