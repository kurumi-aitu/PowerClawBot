import { defineStore } from 'pinia';
import { ref } from 'vue';
import { useUserStore } from './user';
import { WebSocketTransport } from '@xyxandwxx/transport';

// ==================== 类型定义 ====================

export type MessageType = 'user' | 'assistant' | 'system' | 'error';

// ==================== 配置常量 ====================

const WS_CONFIG = {
    HOST: import.meta.env.VITE_WS_HOST || 'localhost',
    PORT: parseInt(import.meta.env.VITE_WS_PORT || '3000'),
    PATH: import.meta.env.VITE_WS_PATH || 'ws',
    RECONNECT_DELAY: 5000,
    HEALTH_CHECK_INTERVAL: 10000
} as const;

const FILTERED_SYSTEM_MESSAGES = ['Connected to Power Claw Bot'];

// ==================== Store 定义 ====================

export const useChatStore = defineStore('chat', () => {
    // ------------------ State ------------------
    const messages = ref<[]>([]);
    const isConnected = ref(false);
    const httpHealthy = ref(false);
    const currentAgent = ref('main');
    const sessionId = ref('');

    // Transport 实例 - 具备自动重连功能
    const transport = new WebSocketTransport(
        'fromWeb',
        WS_CONFIG.HOST,
        WS_CONFIG.PORT,
        WS_CONFIG.PATH + '?token=' + useUserStore().accessToken + (sessionId.value ? '&sessionId=' + sessionId.value : ''),
        WS_CONFIG.RECONNECT_DELAY
    );

    // 是否已认证
    let isAuthenticated = false;

    // ------------------ 消息管理 ------------------
    const addMessage = (message) => {
        messages.value.push(message);
    };

    const clearMessages = () => {
        messages.value = [];
    };

    transport.onConnectedEvent = () => {
        console.log('[Chat] Reconnected');
    }

    transport.onDisconnectedEvent = () => {
        console.log('[Chat] Disconnected');
    }

    // ------------------ Transport 事件处理 ------------------
    // 处理用户消息
    transport.registerHandleMethod('onWeb/userMessage', (message : string, agentName : string) => {
        // todo 特定 agent 接受到的输入消息
    })

    // 处理助手消息
    transport.registerHandleMethod('onWeb/assistantMessage', (message : string, agentName : string) => {
        // todo 处理特定agent 回答的结果
    })

    transport.registerHandleMethod('onWeb/errorMessage', (error : string) => {
        // todo 处理错误消息
        
    })

    transport.registerHandleMethod('onWeb/done', () => {
        // AI 所有回答完成
        console.log('[Chat] All responses completed');
    })

    transport.registerHandleMethod('onWeb/agentDone', (agentName : string) => {
        // 特定智能体回答完成
        console.log(`[Chat] Agent ${agentName} completed`);    
    })

    // ------------------ 连接生命周期 ------------------
    const connect = async (accessToken?: string) => {
        // 避免重复连接
        if (isConnected.value && isAuthenticated) return;

        console.log('[Chat] Connecting...');

        // 启动 transport（自动重连已内置）
        await transport.start();

        // 等待连接建立
        const connected = await transport.waitForConnect(5000);
        if (!connected) {
            console.error('[Chat] Failed to connect');
            return;
        }

        isConnected.value = true;
        console.log('[Chat] Connected');

        // 发送认证请求
        if (accessToken) {
            await authenticate(accessToken);
        }
    };

    const disconnect = () => {
        transport.dispose();
        isConnected.value = false;
        isAuthenticated = false;
        console.log('[Chat] Disconnected');
    };

    // ------------------ 认证 ------------------

    const authenticate = async (accessToken: string) => {
        try {
            const result = await transport.request<{
                success: boolean;
                sessionId: string;
                username?: string;
                message?: string;
            }>('messageChannel/auth', [accessToken, sessionId.value || undefined]);

            if (result.success) {
                isAuthenticated = true;
                sessionId.value = result.sessionId;
                console.log('[Chat] Authenticated successfully:', result.username);

            } else {
                isAuthenticated = false;
                console.error('[Chat] Authentication failed:', result.message);
            }
        } catch (error) {
            isAuthenticated = false;
            console.error('[Chat] Authentication error:', error);
        }
    };

    // ------------------ 发送消息 ------------------

    const sendMessage = async (content: string, agent: string = 'main', documents: unknown[] = []) => {
        if (!isConnected.value || !isAuthenticated) {
            console.error('[Chat] Not connected or not authenticated');
            return;
        }

        try {
            // 使用 transport 发送消息到后端
            await transport.request('messageChannel/fromWebUserMessage', [content]);
        } catch (error) {
            console.error('[Chat] Failed to send message:', error);
            
        }
    };


    // ------------------ 暴露的 API ------------------

    return {
        // State
        messages,
        isConnected,
        httpHealthy,
        currentAgent,
        sessionId,

        // Actions
        connect,
        disconnect,
        sendMessage,
        clearMessages
    };
});
