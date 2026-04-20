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
    messagesApi
} from './api/index.js';

// Stores
export {
    useChatStore,
    type AuthErrorCode,
    type AuthResult
} from '../../web-ui/src/stores/chat.js';
export { useUserStore } from '../../web-ui/src/stores/user.js';
export { useKnowledgeStore } from '../../web-ui/src/stores/knowledge.js';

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
