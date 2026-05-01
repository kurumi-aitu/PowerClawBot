import { autoWired } from '@xyxandwxx/autofac';
import { ILogger, IProcessEnvManager, IToolsLibrary, loggerId, IPowerClawConfig, powerClawConfigId, MCPClientConfig, IMcpToolsLibrary } from "@xyxandwxx/common";
import { MCPClient, MCPClientFactory } from "./mcps/index.js";
import path from "path";
import fs from "fs";

export class McpManager {
    /**
     * MCP 客户端管理器
     */
    private clients: Map<string, MCPClient> = new Map();

    /**
     * 客户端连接状态
     */
    private clientStatus: Map<string, { connected: boolean; error?: string }> = new Map();

    /**
     * 操作锁
     */
    private operationLock: Promise<void> = Promise.resolve();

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
                        this.clientStatus.set(serverName, { connected: true });
                        this.logger?.info(`MCP 客户端已加载: ${serverName}`);
                    } catch (error) {
                        this.logger?.error(`加载 MCP 客户端失败 ${serverName}:`, error);
                        this.clientStatus.set(serverName, {
                            connected: false,
                            error: error instanceof Error ? error.message : String(error)
                        });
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
    public getToolLibrarys(): IMcpToolsLibrary[] {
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

    /**
     * 添加新的MCP服务
     * @param config 服务配置
     * @returns 连接结果
     */
    public addService(config: MCPClientConfig): Promise<IMcpToolsLibrary | undefined> {
        return this.withLock(async () => {
            const name = config.name;
            // 检查服务是否已存在
            if (this.clients.has(name)) {
                throw new Error(`服务 ${name} 已存在`);
            }

            const mcpDir = path.join(this.config.rootDir, 'mcps');

            // 尝试创建并连接客户端
            const client = MCPClientFactory.createClient(mcpDir, config, this.envManager);
            await client.connect();

            // 连接成功，添加到管理器
            this.clients.set(name, client);
            this.clientStatus.set(name, { connected: true });
            this.logger?.info(`MCP 服务已添加: ${name}`);
            return client;
        });
    }

    /**
     * 更新MCP服务配置
     * @param name 服务名称
     * @param config 新的配置
     * @returns 连接结果
     */
    public async updateService(name: string, config: MCPClientConfig): Promise<{ success: boolean; error?: string }> {
        return this.withLock(async () => {
            try {
                // 先断开旧连接
                const oldClient = this.clients.get(name);
                if (oldClient) {
                    await oldClient.disconnect().catch(() => {});
                    this.clients.delete(name);
                }

                const mcpDir = path.join(this.config.rootDir, 'mcps');

                // 尝试创建新连接
                const client = MCPClientFactory.createClient(mcpDir, config, this.envManager);
                await client.connect();

                // 连接成功，更新管理器
                this.clients.set(name, client);
                this.clientStatus.set(name, { connected: true });
                this.logger?.info(`MCP 服务已更新: ${name}`);

                return { success: true };
            } catch (error) {
                const errorMsg = error instanceof Error ? error.message : String(error);
                this.logger?.error(`更新 MCP 服务失败 ${name}:`, error);

                // 记录失败状态
                this.clientStatus.set(name, { connected: false, error: errorMsg });

                return { success: false, error: errorMsg };
            }
        });
    }

    /**
     * 删除MCP服务
     * @param name 服务名称
     */
    public async removeService(name: string): Promise<void> {
        return this.withLock(async () => {
            const client = this.clients.get(name);
            if (client) {
                await client.disconnect().catch(error => {
                    this.logger?.error(`断开服务连接失败 ${name}:`, error);
                });
                this.clients.delete(name);
            }
            this.clientStatus.delete(name);
            this.logger?.info(`MCP 服务已删除: ${name}`);
        });
    }

    /**
     * 获取服务配置（从已连接的客户端）
     * @param name 服务名称
     * @returns 服务配置
     */
    public getServiceConfig(name: string): MCPClientConfig | undefined {
        const client = this.clients.get(name);
        // 注意：这里需要确保MCPClient有config属性，或者从配置文件读取
        return undefined;
    }

    /**
     * 获取所有服务配置
     * @returns 服务配置映射
     */
    public getAllServiceConfigs(): Record<string, MCPClientConfig> {
        // 需要从配置文件读取，而不是从内存中的客户端
        return {};
    }

    /**
     * 获取服务连接状态
     * @param name 服务名称
     * @returns 连接状态
     */
    public getServiceStatus(name: string): { connected: boolean; error?: string } {
        return this.clientStatus.get(name) || { connected: false, error: '服务不存在' };
    }

    /**
     * 获取所有服务连接状态
     * @returns 服务状态映射
     */
    public getAllServiceStatus(): Record<string, { connected: boolean; error?: string }> {
        const status: Record<string, { connected: boolean; error?: string }> = {};
        for (const [name, state] of this.clientStatus.entries()) {
            status[name] = state;
        }
        return status;
    }

    /**
     * 使用锁执行操作，确保并发安全
     */
    private async withLock<T>(operation: () => Promise<T>): Promise<T> {
        const previousLock = this.operationLock;
        let resolveLock: () => void;
        this.operationLock = new Promise(resolve => {
            resolveLock = resolve;
        });

        try {
            await previousLock;
            return await operation();
        } finally {
            resolveLock!();
        }
    }
}

