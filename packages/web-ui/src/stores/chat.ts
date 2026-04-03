import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';
import { useUserStore } from './user';

export interface Message {
    type: 'user' | 'assistant' | 'system' | 'error';
    content: string;
    agent?: string;
    timestamp: string;
}

export const useChatStore = defineStore('chat', () => {
    const messages = ref<Message[]>([]);
    const ws = ref<WebSocket | null>(null);
    const isConnected = ref<boolean>(false);
    const httpHealthy = ref<boolean>(false);
    const currentAgent = ref<string>('main');
    const sessionId = ref<string>('');
    let healthCheckTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let heartbeatTimer: number | null = null;
    let heartbeatTimeoutTimer: number | null = null;
    let reconnectAttempts = 0;
    const MAX_RECONNECT_ATTEMPTS = 5;
    const RECONNECT_DELAY = 3000;
    const HEARTBEAT_INTERVAL = 30000; // 30秒发送一次心跳
    const HEARTBEAT_TIMEOUT = 10000; // 10秒没收到pong就认为断开

    // 连接 WebSocket
    const connect = async (accessToken?: string) => {
        // 停止之前的心跳
        stopHeartbeat();

        // 如果已有连接，先断开
        if (ws.value) {
            ws.value.close();
            ws.value = null;
        }

        const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:3000/ws';
        ws.value = new WebSocket(wsUrl);

        ws.value.onopen = () => {
            console.log('WebSocket connected');

            // 发送认证消息
            if (accessToken) {
                ws.value?.send(JSON.stringify({
                    type: 'auth',
                    accessToken,
                    sessionId: sessionId.value || undefined
                }));
            }

            // 启动心跳
            startHeartbeat();
        };



        ws.value.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                handleMessage(data);
            } catch (error) {
                console.error('Failed to parse WebSocket message:', error);
            }
        };

        ws.value.onclose = (event) => {
            isConnected.value = false;
            stopHeartbeat();
            console.log('WebSocket disconnected, code:', event.code, 'reason:', event.reason);

            // 如果不是正常关闭，尝试重连
            if (event.code !== 1000 && event.code !== 1001) {
                scheduleReconnect();
            }
        };

        ws.value.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    };

    // 启动心跳
    const startHeartbeat = () => {
        if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
        }
        if (heartbeatTimeoutTimer) {
            clearTimeout(heartbeatTimeoutTimer);
            heartbeatTimeoutTimer = null;
        }
        heartbeatTimer = window.setInterval(() => {
            if (ws.value && ws.value.readyState === WebSocket.OPEN) {
                // 发送ping消息
                try {
                    ws.value.send(JSON.stringify({ type: 'ping' }));
                    // 设置心跳超时定时器
                    if (heartbeatTimeoutTimer) {
                        clearTimeout(heartbeatTimeoutTimer);
                    }
                    heartbeatTimeoutTimer = window.setTimeout(() => {
                        console.error('Heartbeat timeout, reconnecting...');
                        if (ws.value) {
                            ws.value.close();
                        }
                    }, HEARTBEAT_TIMEOUT);
                } catch (error) {
                    console.error('Failed to send heartbeat:', error);
                }
            }
        }, HEARTBEAT_INTERVAL);
    };

    // 停止心跳
    const stopHeartbeat = () => {
        if (heartbeatTimer) {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
        }
        if (heartbeatTimeoutTimer) {
            clearTimeout(heartbeatTimeoutTimer);
            heartbeatTimeoutTimer = null;
        }
    };

    // 调度重连
    const scheduleReconnect = () => {
        if (reconnectTimer) return;
        if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
            console.error('Max reconnect attempts reached');
            return;
        }

        reconnectAttempts++;
        console.log(`Scheduling reconnect attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} in ${RECONNECT_DELAY}ms`);

        reconnectTimer = window.setTimeout(async () => {
            reconnectTimer = null;

            const userStore = useUserStore();
            if (!userStore.isLoggedIn) {
                console.log('User not logged in, skipping reconnect');
                return;
            }

            try {
                // 尝试刷新 token
                console.log('Refreshing token before reconnect...');
                await userStore.refresh();

                // 使用新 token 重新连接
                if (userStore.accessToken) {
                    console.log('Reconnecting with new token...');
                    await connect(userStore.accessToken);
                }
            } catch (error) {
                console.error('Failed to refresh token or reconnect:', error);
                // 刷新失败，可能需要重新登录
                if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
                    scheduleReconnect();
                }
            }
        }, RECONNECT_DELAY);
    };

    // 重置重连计数
    const resetReconnectAttempts = () => {
        reconnectAttempts = 0;
    };

    // 处理消息
    const handleMessage = (data: any) => {
        const { type, message, agent, sessionId: sid, timestamp } = data;

        if (type === 'auth_success') {
            isConnected.value = true;
            resetReconnectAttempts();
            console.log('WebSocket authenticated successfully');
        } else if (type === 'auth_error') {
            isConnected.value = false;
            console.error('WebSocket authentication failed:', message);
            // 认证失败，尝试刷新 token 重连
            scheduleReconnect();
        } else if (type === 'system') {
            sessionId.value = sid || '';
            // 过滤掉 "Connected to Power Claw Bot" 消息，不在聊天界面展示
            if (message !== 'Connected to Power Claw Bot') {
                addMessage({
                    type: 'system',
                    content: message,
                    timestamp
                });
            }
        } else if (type === 'assistant_message') {
            addMessage({
                type: 'assistant',
                content: message,
                agent,
                timestamp
            });
        } else if (type === 'error') {
            addMessage({
                type: 'error',
                content: message,
                timestamp
            });
        } else if (type === 'pong') {
            // 收到服务器的pong响应，清除心跳超时定时器
            if (heartbeatTimeoutTimer) {
                clearTimeout(heartbeatTimeoutTimer);
                heartbeatTimeoutTimer = null;
            }
        }
    };

    // 添加消息
    const addMessage = (message: Message) => {
        messages.value.push(message);
    };

    // 发送消息
    const sendMessage = (content: string, agent: string = 'main', documents: any[] = []) => {
        if (!ws.value || !isConnected.value) {
            console.error('WebSocket not connected');
            return;
        }

        // 添加用户消息到列表
        addMessage({
            type: 'user',
            content,
            agent,
            timestamp: new Date().toISOString()
        });

        // 发送到服务器
        ws.value.send(JSON.stringify({
            type: 'user_message',
            content,
            agentName: agent,
            documents
        }));
    };

    // 断开连接
    const disconnect = () => {
        // 清除重连定时器
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        // 停止心跳
        stopHeartbeat();
        if (ws.value) {
            ws.value.close();
            ws.value = null;
        }
        isConnected.value = false;
    };

    // 启动健康检查
    const startHealthCheck = () => {
        // 立即执行一次
        checkHealth();
        // 每 10 秒检查一次
        healthCheckTimer = window.setInterval(() => {
            checkHealth();
        }, 10000);
    };

    // 停止健康检查
    const stopHealthCheck = () => {
        if (healthCheckTimer !== null) {
            clearInterval(healthCheckTimer);
            healthCheckTimer = null;
        }
        httpHealthy.value = false;
    };

    // 检查健康状态
    const checkHealth = async () => {
        try {
            const response = await axios.get('/api/health', { timeout: 5000 });
            httpHealthy.value = response.data.success === true;
        } catch (error) {
            httpHealthy.value = false;
            console.error('Health check failed:', error);
        }
    };

    // 清空消息
    const clearMessages = () => {
        messages.value = [];
    };

    return {
        messages,
        isConnected,
        httpHealthy,
        currentAgent,
        sessionId,
        connect,
        sendMessage,
        disconnect,
        clearMessages,
        startHealthCheck,
        stopHealthCheck,
        resetReconnectAttempts
    };
});
