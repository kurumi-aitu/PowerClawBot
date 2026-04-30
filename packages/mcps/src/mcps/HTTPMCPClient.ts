import { StreamableHTTPClientTransport, type StreamableHTTPClientTransportOptions } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { BaseMCPClient } from './BaseMCPClient.js';
import { MCPClientConfig } from '@xyxandwxx/common';

export class HTTPMCPClient extends BaseMCPClient {
    constructor(config: MCPClientConfig) {
        super(config);
        if (!config.url) {
            throw new Error('URL is required for HTTP transport');
        }
    }

    async createTransport(): Promise<Transport> {
        const url = new URL(this.config.url!);
        
        const options: StreamableHTTPClientTransportOptions = {
            requestInit: {
                headers: this.config.headers
            }
        };

        return new StreamableHTTPClientTransport(url, options);
    }
}
