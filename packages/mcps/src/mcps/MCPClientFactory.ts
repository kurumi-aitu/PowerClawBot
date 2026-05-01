import { MCPClientConfig, MCPTransportType } from '@xyxandwxx/common';
import { StdioMCPClient } from './StdioMCPClient.js';
import { HTTPMCPClient } from './HTTPMCPClient.js';
import { SSEMCPClient } from './SSEMCPClient.js';
import { WebSocketMCPClient } from './WebSocketMCPClient.js';
import { IProcessEnvManager } from '@xyxandwxx/common';
import { MCPClient } from './types.js';
import { StreamableHTTPClient } from './StreamableHTTPClient.js';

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
            case MCPTransportType.STREAMABLE_HTTP:
                return new StreamableHTTPClient(config);
            default:
                throw new Error(`Unsupported transport type: ${config.transportType}`);
        }
    }

}
