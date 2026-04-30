import { autoWired } from '@xyxandwxx/autofac';
import { ILogger, IProcessEnvManager, IToolsLibrary, loggerId, IPowerClawConfig, powerClawConfigId, MCPClientConfig } from "@xyxandwxx/common";
import { MCPClient, MCPClientFactory } from "./mcps/index.js";
import path from "path";
import fs from "fs";

export class McpManager {
    /**
     * MCP 客户端管理器
     */
    private clients: Map<string, MCPClient> = new Map();


     /**
      * MCP 服务配置
      */
    private config : IPowerClawConfig;
    /**
     * 日志记录器
     */
    private logger : ILogger;
    /**
     * 环境变量管理器
     */
    private envManager : IProcessEnvManager;
    /**
     * 构造函数
     */
    constructor(config: IPowerClawConfig, logger: ILogger, envManager: IProcessEnvManager) {
        this.config = config;
        this.logger = logger;
        this.envManager = envManager;
    }

    /**
     * 加载所有的 MCP 客户端
     */
    public async loadServices() : Promise<void> {
        const mcpDir = path.join(this.config!.rootDir, 'mcps');
        const configPath = path.join(mcpDir, 'mcp.json');

        if (!fs.existsSync(configPath)) {
            this.logger?.warn(`MCP 配置文件不存在: ${configPath}`);
            return;
        }

        try {
            const configContent = fs.readFileSync(configPath, 'utf-8');
            const mcpConfig = JSON.parse(configContent);

            if (!mcpConfig.mcpServers || typeof mcpConfig.mcpServers !== 'object') {
                this.logger?.error('MCP 配置文件格式错误: 缺少 mcpServers 字段');
                return;
            }

            const servers = mcpConfig.mcpServers;
            
            const promises: Promise<void>[] = [];
            
            for (const [serverName, serverConfig] of Object.entries(servers)) {
                const config = serverConfig as MCPClientConfig;
                
                const promise = (async () => {
                    try {
                        this.logger?.debug(`[McpManager] Loading MCP client: ${serverName}`);
                        const client = MCPClientFactory.createClient(mcpDir, config, this.envManager);
                        await client.connect();
                        this.clients.set(serverName, client);
                        this.logger?.info(`MCP 客户端已加载: ${serverName}`);
                    } catch (error) {
                        this.logger?.error(`加载 MCP 客户端失败 ${serverName}:`, error);
                    }
                })();
                
                promises.push(promise);
            }
            
            await Promise.all(promises);
        } catch (error) {
            this.logger?.error('解析 MCP 配置文件失败:', error);
        }
    }

    /**
     * 获取所有客户端
     * @returns 客户端映射
     */
    public getClients(): Map<string, MCPClient> {
        return this.clients;
    }
    
    /**
     * 获取所有工具库
     * @returns 工具库数组
     */
    public getToolLibrarys(): IToolsLibrary[] {
        return [...this.clients.values()];
    }

    /**
     * 获取指定客户端
     * @param name 客户端名称
     * @returns 客户端
     */
    public getClient(name: string): MCPClient | undefined {
        return this.clients.get(name);
    }

    /**
     * 断开所有客户端连接
     */
    public async disconnectAll(): Promise<void> {
        const disconnectPromises: Promise<void>[] = [];
        
        for (const [name, client] of this.clients.entries()) {
            disconnectPromises.push(
                client.disconnect().catch(error => {
                    this.logger?.error(`断开客户端连接失败 ${name}:`, error);
                })
            );
        }

        await Promise.all(disconnectPromises);
        this.clients.clear();
    }

    /**
     * 断开指定客户端连接
     * @param name 客户端名称
     */
    public async disconnect(name: string): Promise<void> {
        const client = this.clients.get(name);
        if (client) {
            await client.disconnect();
            this.clients.delete(name);
        }
    }

    /**
     * 重新加载所有服务
     */
    public async reloadServices(): Promise<void> {
        await this.disconnectAll();
        await this.loadServices();
    }
}

