import { defineStore } from 'pinia';
import { ref } from 'vue';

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
    const currentAgent = ref<string>('main');
    const sessionId = ref<string>('');

    // 连接 WebSocket
    const connect = () => {
        const wsUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:3000/ws';
        ws.value = new WebSocket(wsUrl);

        ws.value.onopen = () => {
            isConnected.value = true;
            console.log('WebSocket connected');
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
            addMessage({
                type: 'system',
                content: message,
                timestamp
            });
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

    // 清空消息
    const clearMessages = () => {
        messages.value = [];
    };

    return {
        messages,
        isConnected,
        currentAgent,
        sessionId,
        connect,
        sendMessage,
        disconnect,
        clearMessages
    };
});
