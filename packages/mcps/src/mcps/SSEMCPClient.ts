import { SSEClientTransport, type SSEClientTransportOptions } from '@modelcontextprotocol/sdk/client/sse.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { BaseMCPClient } from './BaseMCPClient.js';
import { MCPClientConfig } from '@xyxandwxx/common';

export class SSEMCPClient extends BaseMCPClient {
    constructor(config: MCPClientConfig) {
        super(config);
        if (!config.url) {
            throw new Error('URL is required for SSE transport');
        }
    }

    async createTransport(): Promise<Transport> {
        const url = new URL(this.config.url!);
        
        const options: SSEClientTransportOptions = {
            requestInit: {
                headers: this.config.headers
            }
        };

        return new SSEClientTransport(url, options);
    }
}
