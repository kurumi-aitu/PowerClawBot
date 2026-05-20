import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { BaseMCPClient } from './BaseMCPClient.js';
export class HTTPMCPClient extends BaseMCPClient {
    constructor(config) {
        super(config);
        if (!config.url) {
            throw new Error('URL is required for HTTP transport');
        }
    }
    async createTransport() {
        const url = new URL(this.config.url);
        const options = {
            requestInit: {
                headers: this.config.headers
            }
        };
        return new StreamableHTTPClientTransport(url, options);
    }
}
