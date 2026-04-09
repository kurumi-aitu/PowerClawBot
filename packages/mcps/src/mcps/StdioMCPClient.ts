import { StdioClientTransport, type StdioServerParameters } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { MCPClientConfig } from './types.js';
import { BaseMCPClient } from './BaseMCPClient.js';
import { IProcessEnvManager } from '@xyxandwxx/common';

export class StdioMCPClient extends BaseMCPClient {
    /**
     * 环境变量管理器
     */
    private envManager : IProcessEnvManager;
    
    constructor(private baseDir: string, config: MCPClientConfig, envManager: IProcessEnvManager) {
        super(config);
        this.envManager = envManager;
        if (!config.command) {
            throw new Error('Command is required for stdio transport');
        }
        
    }

    /**
     * 检测环境依赖
     */
    private checkDependency() {
        
    }

    async createTransport(): Promise<Transport> {
        const serverParams: StdioServerParameters = {
            command: this.config.command!,
            args: this.config.args,
            cwd: this.baseDir,
            // @ts-ignore
            env: {
                ...process.env,
                PATH: await this.envManager.joinPythonPATH(await this.envManager.joinNodePATH()),
            },
            
        };

        return new StdioClientTransport(serverParams);
    }
}
