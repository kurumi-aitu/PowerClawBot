export enum MCPTransportType {
    STDIO = 'stdio',
    HTTP = 'http',
    SSE = 'sse',
    WEBSOCKET = 'websocket'
}

export interface MCPMessage {
    jsonrpc: '2.0';
    id?: string | number | null;
    method?: string;
    params?: any;
    result?: any;
    error?: {
        code: number;
        message: string;
        data?: any;
    };
}

export interface MCPTool {
    name: string;
    description: string;
    inputSchema: any;
}

export interface MCPResource {
    uri: string;
    name: string;
    description?: string;
    mimeType?: string;
}

export interface MCPResourceContent {
    uri: string;
    mimeType?: string;
    text?: string;
    blob?: string;
}

export interface MCPCapabilities {
    tools?: {
        listChanged?: boolean;
    };
    resources?: {
        subscribe?: boolean;
        listChanged?: boolean;
    };
    prompts?: {
        listChanged?: boolean;
    };
}

export interface MCPClientConfig {
    transportType: MCPTransportType;
    command?: string;
    args?: string[];
    url?: string;
    headers?: Record<string, string>;
    timeout?: number;
    shell?: boolean;
}

export interface MCPServiceConfig extends MCPClientConfig {
    name: string;
    enabled: boolean;
}

export interface MCPServiceConfigFile {
    services: MCPServiceConfig[];
}

export interface MCPClient {
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    isConnected(): boolean;
    listTools(): Promise<MCPTool[]>;
    callTool(name: string, args: any): Promise<any>;
    listResources(): Promise<MCPResource[]>;
    readResource(uri: string): Promise<MCPResourceContent>;
    on(event: string, callback: (...args: any[]) => void): void;
    off(event: string, callback: (...args: any[]) => void): void;
}
