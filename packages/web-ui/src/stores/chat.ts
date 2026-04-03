import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';
import { useUserStore } from './user';

// ==================== 类型定义 ====================

export type MessageType = 'user' | 'assistant' | 'system' | 'error';

export interface Message {
    type: MessageType;
    content: string;
    agent?: string;
    timestamp: string;
}

interface WebSocketMessage {
    type: string;
    message?: string;
    agent?: string;
    sessionId?: string;
    timestamp?: string;
}

// ==================== 配置常量 ====================

const WS_CONFIG = {
    URL: import.meta.env.VITE_WS_URL || 'ws://localhost:3000/ws',
    MAX_RECONNECT_ATTEMPTS: 5,
    RECONNECT_DELAY: 3000,
    HEARTBEAT_INTERVAL: 30000,  // 30秒发送一次心跳
    HEARTBEAT_TIMEOUT: 10000,   // 10秒没收到pong就认为断开
    HEALTH_CHECK_INTERVAL: 10000
} as const;

const WS_MESSAGE_TYPE = {
    AUTH: 'auth',
    AUTH_SUCCESS: 'auth_success',
    AUTH_ERROR: 'auth_error',
    PING: 'ping',
    PONG: 'pong',
    SYSTEM: 'system',
    USER_MESSAGE: 'user_message',
    ASSISTANT_MESSAGE: 'assistant_message',
    ERROR: 'error'
} as const;

const FILTERED_SYSTEM_MESSAGES = ['Connected to Power Claw Bot'];

// ==================== Store 定义 ====================

export const useChatStore = defineStore('chat', () => {
    // ------------------ State ------------------
    const messages = ref<Message[]>([]);
    const ws = ref<WebSocket | null>(null);
    const isConnected = ref(false);
    const httpHealthy = ref(false);
    const currentAgent = ref('main');
    const sessionId = ref('');

    // ------------------ 定时器状态 ------------------
    const timers = {
        healthCheck: null as number | null,
        reconnect: null as number | null,
        heartbeat: null as number | null,
        heartbeatTimeout: null as number | null
    };

    let reconnectAttempts = 0;

    // ------------------ 工具函数 ------------------

    const clearTimer = (timerKey: keyof typeof timers) => {
        const timer = timers[timerKey];
        if (timer !== null) {
            timerKey === 'healthCheck' || timerKey === 'heartbeat'
                ? clearInterval(timer)
                : clearTimeout(timer);
            timers[timerKey] = null;
        }
    };

    const clearAllTimers = () => {
        (Object.keys(timers) as Array<keyof typeof timers>).forEach(clearTimer);
    };

    // ------------------ 消息管理 ------------------

    const addMessage = (message: Message) => {
        messages.value.push(message);
    };

    const clearMessages = () => {
        messages.value = [];
    };

    const createUserMessage = (content: string, agent: string): Message => ({
        type: 'user',
        content,
        agent,
        timestamp: new Date().toISOString()
    });

    // ------------------ WebSocket 生命周期 ------------------

    const connect = async (accessToken?: string) => {
        // 避免重复连接
        if(isConnected.value) return;
        console.trace('[WebSocket] Connecting...');
        stopHeartbeat();
        closeExistingConnection();

        ws.value = new WebSocket(WS_CONFIG.URL);
        setupWebSocketHandlers(ws.value, accessToken);
    };

    const closeExistingConnection = () => {
        if (ws.value) {
            ws.value.close();
            ws.value = null;
        }
    };

    const disconnect = () => {
        clearTimer('reconnect');
        stopHeartbeat();
        closeExistingConnection();
        isConnected.value = false;
    };

    // ------------------ WebSocket 事件处理 ------------------

    const setupWebSocketHandlers = (socket: WebSocket, accessToken?: string) => {
        socket.onopen = () => {
            console.log('[WebSocket] Connected');
            sendAuthMessage(accessToken);
            startHeartbeat();
        };

        socket.onmessage = (event) => {
            try {
                const data: WebSocketMessage = JSON.parse(event.data);
                handleMessage(data);
            } catch (error) {
                console.error('[WebSocket] Failed to parse message:', error);
            }
        };

        socket.onclose = (event) => {
            isConnected.value = false;
            stopHeartbeat();
            console.log(`[WebSocket] Disconnected (code: ${event.code}, reason: ${event.reason})`);

            if (!isNormalClose(event.code)) {
                scheduleReconnect();
            }
        };

        socket.onerror = (error) => {
            console.error('[WebSocket] Error:', error);
        };
    };

    const isNormalClose = (code: number) => code === 1000 || code === 1001;

    const sendAuthMessage = (accessToken?: string) => {
        if (!accessToken || !ws.value) return;

        ws.value.send(JSON.stringify({
            type: WS_MESSAGE_TYPE.AUTH,
            accessToken,
            sessionId: sessionId.value || undefined
        }));
    };

    // ------------------ 消息类型处理 ------------------

    const handleMessage = (data: WebSocketMessage) => {
        const handlers: Record<string, () => void> = {
            [WS_MESSAGE_TYPE.AUTH_SUCCESS]: () => handleAuthSuccess(),
            [WS_MESSAGE_TYPE.AUTH_ERROR]: () => handleAuthError(data.message),
            [WS_MESSAGE_TYPE.SYSTEM]: () => handleSystemMessage(data),
            [WS_MESSAGE_TYPE.ASSISTANT_MESSAGE]: () => handleAssistantMessage(data),
            [WS_MESSAGE_TYPE.ERROR]: () => handleErrorMessage(data),
            [WS_MESSAGE_TYPE.PONG]: () => handlePong()
        };

        handlers[data.type]?.();
    };

    const handleAuthSuccess = () => {
        isConnected.value = true;
        reconnectAttempts = 0;
        console.log('[WebSocket] Authenticated successfully');
    };

    const handleAuthError = (message?: string) => {
        isConnected.value = false;
        console.error('[WebSocket] Authentication failed:', message);
        scheduleReconnect();
    };

    const handleSystemMessage = (data: WebSocketMessage) => {
        sessionId.value = data.sessionId || '';

        if (data.message && !FILTERED_SYSTEM_MESSAGES.includes(data.message)) {
            addMessage({
                type: 'system',
                content: data.message,
                timestamp: data.timestamp!
            });
        }
    };

    const handleAssistantMessage = (data: WebSocketMessage) => {
        addMessage({
            type: 'assistant',
            content: data.message!,
            agent: data.agent,
            timestamp: data.timestamp!
        });
    };

    const handleErrorMessage = (data: WebSocketMessage) => {
        addMessage({
            type: 'error',
            content: data.message!,
            timestamp: data.timestamp!
        });
    };

    const handlePong = () => {
        clearTimer('heartbeatTimeout');
    };

    // ------------------ 心跳机制 ------------------

    const startHeartbeat = () => {
        stopHeartbeat();

        timers.heartbeat = window.setInterval(() => {
            if (ws.value?.readyState === WebSocket.OPEN) {
                sendPing();
            }
        }, WS_CONFIG.HEARTBEAT_INTERVAL);
    };

    const stopHeartbeat = () => {
        clearTimer('heartbeat');
        clearTimer('heartbeatTimeout');
    };

    const sendPing = () => {
        try {
            ws.value!.send(JSON.stringify({ type: WS_MESSAGE_TYPE.PING }));
            timers.heartbeatTimeout = window.setTimeout(() => {
                console.error('[WebSocket] Heartbeat timeout, reconnecting...');
                ws.value?.close();
            }, WS_CONFIG.HEARTBEAT_TIMEOUT);
        } catch (error) {
            console.error('[WebSocket] Failed to send heartbeat:', error);
        }
    };

    // ------------------ 重连机制 ------------------

    const scheduleReconnect = () => {
        if (timers.reconnect) return;
        if (reconnectAttempts >= WS_CONFIG.MAX_RECONNECT_ATTEMPTS) {
            console.error('[WebSocket] Max reconnect attempts reached');
            return;
        }

        reconnectAttempts++;
        console.log(`[WebSocket] Reconnecting ${reconnectAttempts}/${WS_CONFIG.MAX_RECONNECT_ATTEMPTS} in ${WS_CONFIG.RECONNECT_DELAY}ms`);

        timers.reconnect = window.setTimeout(attemptReconnect, WS_CONFIG.RECONNECT_DELAY);
    };

    const attemptReconnect = async () => {
        timers.reconnect = null;

        const userStore = useUserStore();
        if (!userStore.isLoggedIn) {
            console.log('[WebSocket] User not logged in, skipping reconnect');
            return;
        }

        try {
            console.log('[WebSocket] Refreshing token before reconnect...');
            await userStore.refresh();

            if (userStore.accessToken) {
                console.log('[WebSocket] Reconnecting with new token...');
                await connect(userStore.accessToken);
            }
        } catch (error) {
            console.error('[WebSocket] Failed to refresh token or reconnect:', error);
            if (reconnectAttempts < WS_CONFIG.MAX_RECONNECT_ATTEMPTS) {
                scheduleReconnect();
            }
        }
    };

    // ------------------ 发送消息 ------------------

    const sendMessage = (content: string, agent: string = 'main', documents: unknown[] = []) => {
        if (!ws.value || !isConnected.value) {
            console.error('[WebSocket] Not connected');
            return;
        }

        addMessage(createUserMessage(content, agent));

        ws.value.send(JSON.stringify({
            type: WS_MESSAGE_TYPE.USER_MESSAGE,
            content,
            agentName: agent,
            documents
        }));
    };

    // ------------------ 健康检查 ------------------

    const startHealthCheck = () => {
        checkHealth();
        timers.healthCheck = window.setInterval(checkHealth, WS_CONFIG.HEALTH_CHECK_INTERVAL);
    };

    const stopHealthCheck = () => {
        clearTimer('healthCheck');
        httpHealthy.value = false;
    };

    const checkHealth = async () => {
        try {
            const response = await axios.get('/api/health', { timeout: 5000 });
            httpHealthy.value = response.data.success === true;
        } catch (error) {
            httpHealthy.value = false;
            console.error('[Health] Check failed:', error);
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
        clearMessages,
        startHealthCheck,
        stopHealthCheck
    };
});
