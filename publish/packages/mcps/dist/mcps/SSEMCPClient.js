import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';
import { BaseMCPClient } from './BaseMCPClient.js';
export class SSEMCPClient extends BaseMCPClient {
    constructor(config) {
        super(config);
        if (!config.url) {
            throw new Error('URL is required for SSE transport');
        }
    }
    async createTransport() {
        const url = new URL(this.config.url);
        const options = {
            requestInit: {
                headers: this.config.headers
            }
        };
        return new SSEClientTransport(url, options);
    }
}
