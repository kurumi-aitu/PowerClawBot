export * from '@/stores/theme.js';
// 从 agent-chat 导出 store
export { useUserStore, useChatStore } from '@xyxandwxx/agent-chat';

// 本地定义类型（agent-chat 未从主入口导出）
export type AuthErrorCode = 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'TOKEN_MISSING' | 'AUTH_FAILED' | 'USER_NOT_FOUND' | 'SESSION_ERROR' | 'SERVICE_ERROR';

export interface AuthResult {
  success: boolean;
  sessionId?: string;
  message?: string;
  code?: AuthErrorCode;
}
