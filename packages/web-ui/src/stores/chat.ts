import { defineStore } from 'pinia';
import { ref } from 'vue';
import axios from 'axios';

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

    // 连接 WebSocket
    const connect = (accessToken?: string) => {
        const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:3000/ws';
        ws.value = new WebSocket(wsUrl);

        ws.value.onopen = () => {
            isConnected.value = true;
            console.log('WebSocket connected');

            // 发送认证消息
            if (accessToken) {
                ws.value?.send(JSON.stringify({
                    type: 'auth',
                    accessToken,
                    sessionId: sessionId.value || undefined
                }));
            }
        };

        ws.value.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                handleMessage(data);
            } catch (error) {
                console.error('Failed to parse WebSocket message:', error);
            }
        };

        ws.value.onclose = () => {
            isConnected.value = false;
            console.log('WebSocket disconnected');
        };

        ws.value.onerror = (error) => {
            console.error('WebSocket error:', error);
        };
    };

    // 处理消息
    const handleMessage = (data: any) => {
        const { type, message, agent, sessionId: sid, timestamp } = data;

        if (type === 'system') {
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
        if (ws.value) {
            ws.value.close();
            ws.value = null;
        }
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
        stopHealthCheck
    };
});
