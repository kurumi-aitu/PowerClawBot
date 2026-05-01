import { Client, type ClientOptions } from '@modelcontextprotocol/sdk/client/index.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { MCPClient, MCPTool, MCPResource, MCPResourceContent } from './types.js';
import { IAgentBuildMessageContext, ITools, IToolsLibrary, IWorkflowPromptContext, MCPClientConfig, MCPTransportType, ToolCallContext, ToolsLibraryType } from '@xyxandwxx/common';

export abstract class BaseMCPClient implements MCPClient {
    public config: MCPClientConfig;
    protected client: Client;
    protected eventHandlers: Map<string, Set<(...args: any[]) => void>> = new Map();
    /**
     * MCP工具库类型
     */
    toolsLibraryType: ToolsLibraryType.mcp = ToolsLibraryType.mcp;
    /**
     * MCP传输类型
     */
    transportType: MCPTransportType = MCPTransportType.STDIO;

    constructor(config: MCPClientConfig) {
        this.config = config;
        
        const clientOptions: ClientOptions = {
            capabilities: {}
        };

        this.client = new Client(
            {
                name: 'mcp-client',
                version: '1.0.0'
            },
            clientOptions
        );

        this.setupEventHandlers();
        this.transportType = config.transportType;
    }
    
    /**
     * 客户端名称
     */
    public name: string = '';
    /**
     * 客户端描述
     */
    public describe: string = '';
    /**
     * 工具库
     */
    public tools: ITools[] = [];
    

    private setupEventHandlers(): void {
        this.client.onerror = (error: Error) => {
            this.emit('error', error);
        };

        this.client.onclose = () => {
            this.emit('disconnect');
        };
    }


    abstract createTransport(): Promise<Transport>;

    async connect(): Promise<void> {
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

    async disconnect(): Promise<void> {
        if (!this.isConnected()) {
            return;
        }

        await this.client.close();
        this.emit('disconnect');
    }

    public isConnected(): boolean {
        return this.client.getServerCapabilities() !== undefined;
    }

    /**
     * 列出工具
     */
    async listTools(): Promise<MCPTool[]> {
        const response = await this.client.listTools();
        return response.tools.map(tool => 
            new MCPTool(tool.name, tool.description || '', tool.inputSchema, this)
        );
    }
    
    /**
     * 调用工具
     * @param context 工具调用上下文
     * @param args 工具参数
     * @returns 工具调用结果
     */
    async call(context : ToolCallContext, args: Record<string, any>): Promise<any> {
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
    async listResources(): Promise<MCPResource[]> {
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
    async readResource(uri: string): Promise<MCPResourceContent> {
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

    protected emit(event: string, ...args: any[]): void {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.forEach(handler => handler(...args));
        }
    }

    on(event: string, callback: (...args: any[]) => void): void {
        if (!this.eventHandlers.has(event)) {
            this.eventHandlers.set(event, new Set());
        }
        this.eventHandlers.get(event)!.add(callback);
    }

    off(event: string, callback: (...args: any[]) => void): void {
        const handlers = this.eventHandlers.get(event);
        if (handlers) {
            handlers.delete(callback);
        }
    }
}
