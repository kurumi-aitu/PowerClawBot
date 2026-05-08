import { WebSocketClientTransport } from '@modelcontextprotocol/sdk/client/websocket.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { BaseMCPClient } from './BaseMCPClient.js';
import { MCPClientConfig } from '@xyxandwxx/common';

export class WebSocketMCPClient extends BaseMCPClient {
    constructor(config: MCPClientConfig) {
        super(config);
        if (!config.url) {
            throw new Error('URL is required for WebSocket transport');
        }
    }

    async createTransport(): Promise<Transport> {
        const url = new URL(this.config.url!);
        return new WebSocketClientTransport(url);
    }
}
