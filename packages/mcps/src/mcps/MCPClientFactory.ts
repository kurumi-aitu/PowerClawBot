import { MCPClientConfig, MCPTransportType } from '@xyxandwxx/common';
import { StdioMCPClient } from './StdioMCPClient.js';
import { HTTPMCPClient } from './HTTPMCPClient.js';
import { SSEMCPClient } from './SSEMCPClient.js';
import { WebSocketMCPClient } from './WebSocketMCPClient.js';
import { IProcessEnvManager } from '@xyxandwxx/common';
import { MCPClient } from './types.js';

export class MCPClientFactory {

    /**
     * 创建 MCP 客户端
     * @param baseDir 基础目录
     * @param config 配置
     * @returns MCP 客户端
     */
    static createClient(baseDir: string, config: MCPClientConfig, envManager: IProcessEnvManager): MCPClient {
        switch (config.transportType) {
            case MCPTransportType.STDIO:
                return new StdioMCPClient(baseDir, config, envManager);
            
            case MCPTransportType.HTTP:
                return new HTTPMCPClient(config);
            
            case MCPTransportType.SSE:
                return new SSEMCPClient(config);
            
            case MCPTransportType.WEBSOCKET:
                return new WebSocketMCPClient(config);
            
            default:
                throw new Error(`Unsupported transport type: ${config.transportType}`);
        }
    }

    // static createStdioClient(baseDir: string, command: string, args?: string[], timeout?: number): MCPClient {
    //     return this.createClient(baseDir, {
    //         transportType: MCPTransportType.STDIO,
    //         command,
    //         args,
    //         timeout
    //     });
    // }

    // static createHTTPClient(baseDir: string, url: string, headers?: Record<string, string>, timeout?: number): MCPClient {
    //     return this.createClient(baseDir, {
    //         transportType: MCPTransportType.HTTP,
    //         url,
    //         headers,
    //         timeout
    //     });
    // }

    // static createSSEClient(baseDir: string, url: string, headers?: Record<string, string>, timeout?: number): MCPClient {
    //     return this.createClient(baseDir, {
    //         transportType: MCPTransportType.SSE,
    //         url,
    //         headers,
    //         timeout
    //     });
    // }

    // static createWebSocketClient(baseDir: string, url: string, headers?: Record<string, string>, timeout?: number): MCPClient {
    //     return this.createClient(baseDir, {
    //         transportType: MCPTransportType.WEBSOCKET,
    //         url,
    //         headers,
    //         timeout
    //     });
    // }
}
