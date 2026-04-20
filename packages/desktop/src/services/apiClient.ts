import { createStandardInstance, setApiInstance } from '@xyxandwxx/api-gateway/client';
import { authService } from './auth';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';

/**
 * 初始化 API Gateway 客户端
 * 配置 axios 实例：自动附加 Token、统一处理 401
 */
export async function initApiClient() {
  const instance = await createStandardInstance(API_BASE_URL, {
    getToken: () => authService.getToken(),
    onUnauthorized: () => {
      // Token 过期或无效，清除认证状态
      console.warn('[API] Token unauthorized, clearing auth');
      authService.clearAuth();

      // 延迟刷新，避免在自动登录过程中立即清除
      // 让用户看到错误信息
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    },
  });

  setApiInstance(instance);
  console.log('[API] Client initialized with base URL:', API_BASE_URL);
}

// 应用启动时自动初始化
initApiClient().catch(err => {
  console.error('Failed to initialize API client:', err);
});
