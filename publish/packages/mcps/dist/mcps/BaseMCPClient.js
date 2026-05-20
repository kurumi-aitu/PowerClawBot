import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { MCPTool } from './types.js';
export class BaseMCPClient {
    config;
    client;
    eventHandlers = new Map();
    constructor(config) {
        this.config = config;
        const clientOptions = {
            capabilities: {}
        };
        this.client = new Client({
            name: 'mcp-client',
            version: '1.0.0'
        }, clientOptions);
        this.setupEventHandlers();
    }
    /**
     * 客户端名称
     */
    name = '';
    /**
     * 客户端描述
     */
    describe = '';
    /**
     * 工具库
     */
    tools = [];
    setupEventHandlers() {
        this.client.onerror = (error) => {
            this.emit('error', error);
        };
        this.client.onclose = () => {
            this.emit('disconnect');
        };
    }
    async connect() {
        if (this.isConnected()) {
            return;
        }
        const transport = await this.createTransport();
        await this.client.connect(transport);
        this.emit('connect');
        this.name = this.config.name;
        this.describe = this.config.describe;
        this.tools = await this.listTools();
    }
    async disconnect() {
        if (!this.isConnected()) {
            return;
        }
        await this.client.close();
        this.emit('disconnect');
    }
    isConnected() {
        return this.client.getServerCapabilities() !== undefined;
    }
    /**
     * 列出工具
     */
    async listTools() {
        const response = await this.client.listTools();
        return response.tools.map(tool => new MCPTool(tool.name, tool.description || '', tool.inputSchema, this));
    }
    /**
     * 调用工具
     * @param context 工具调用上下文
     * @param args 工具参数
     * @returns 工具调用结果
     */
    async call(context, args) {
        const name = context.toolName;
        const response = await this.client.callTool({
            name,
            arguments: args
        });
        return response;
    }
    /**
     * 列出资源
     */
    async listResources() {
        const response = await this.client.listResources();
        return response.resources.map(resource => ({
            uri: resource.uri,
            name: resource.name,
            description: resource.description,
            mimeType: resource.mimeType
        }));
    }
    /**
     * 读取资源内容
     */
    async readResource(uri) {
        const response = await this.client.readResource({ uri });
        const content = response.contents[0];
        if (!content) {
            throw new Error('No content returned from resource');
        }
        return {
            uri: content.uri,
            mimeType: content.mimeType,
            text: 'text' in content ? content.text : undefined,
            blob: 'blob' in content ? content.blob : undefined
        };
    }
    emit(event, ...args) {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.forEach(handler => handler(...args));
        }
    }
    on(event, callback) {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, new Set());
        }
        this.eventHandlers.get(event).add(callback);
    }
    off(event, callback) {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.delete(callback);
        }
    }
}
