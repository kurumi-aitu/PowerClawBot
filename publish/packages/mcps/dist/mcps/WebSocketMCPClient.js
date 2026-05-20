import { WebSocketClientTransport } from '@modelcontextprotocol/sdk/client/websocket.js';
import { BaseMCPClient } from './BaseMCPClient.js';
export class WebSocketMCPClient extends BaseMCPClient {
    constructor(config) {
        super(config);
        if (!config.url) {
            throw new Error('URL is required for WebSocket transport');
        }
    }
    async createTransport() {
        const url = new URL(this.config.url);
        return new WebSocketClientTransport(url);
    }
}
