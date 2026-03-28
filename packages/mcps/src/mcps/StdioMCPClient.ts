import { StdioClientTransport, type StdioServerParameters } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { MCPClientConfig } from './types';
import { BaseMCPClient } from './BaseMCPClient';

export class StdioMCPClient extends BaseMCPClient {
    constructor(private baseDir: string, config: MCPClientConfig) {
        super(config);
        if (!config.command) {
            throw new Error('Command is required for stdio transport');
        }
    }

    createTransport(): Transport {
        const serverParams: StdioServerParameters = {
            command: this.config.command!,
            args: this.config.args,
            cwd: this.baseDir,
            // @ts-ignore
            env: {
                ...process.env,
            },
            
        };

        return new StdioClientTransport(serverParams);
    }
}
