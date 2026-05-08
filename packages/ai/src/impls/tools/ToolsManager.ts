import { agentManagerId, envManagerId, IAgent, IAgentBuildMessageContext, IAgentManager, IProcessEnvManager, ISkillManager, IToolsManager, IWorkflowPromptContext, skillManagerId, knowledgeManagerId, IKnowledgeManager, ToolCallContext, pageRouterManagerId, IPageRouterManager, IAgentMemorySystem, agentMemorySystemId, ToolsLibraryType, IMcpToolsLibrary, MCPClientConfig, ITaskManager, tasksManagerId } from "@xyxandwxx/common";
import { McpManager } from '@xyxandwxx/mcps';
import fs from "node:fs/promises";
import path from "node:path";
import { ILogger, loggerId, IPowerClawConfig, powerClawConfigId, IToolsLibrary, ITools } from "@xyxandwxx/common";
import { autoWired } from "@xyxandwxx/autofac";
import { Tool } from "./Tool.js";
import { FileOperatorToolLibrary } from "../innerTools/FileOperatorToolLibrary.js";
import { AgentAndSkillsManagerLibrary } from "../innerTools/AgentAndSkillsManagerLibrary.js";
import { EnvManagerToolLibrary } from "../innerTools/EnvManagerToolLibrary.js";
import { StaticPageManagerLibrary } from "../innerTools/StaticPageManagerLibrary.js";
import { CronTaskToolLibrary } from "../innerTools/CronTaskToolLibrary.js";

/**
 * 工具库实现
 */
class ToolsLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string;

    /**
     * 工具库描述
     */
    public describe: string;

    /**
     * 工具库工具列表
     */
    public tools: ITools[] = [];

    /**
     * 构造函数
     * @param name 工具库名称
     * @param describe 工具库描述
     */
    constructor(name: string, describe: string) {
        this.name = name;
        this.describe = describe;
    }
    
    public toolsLibraryType: ToolsLibraryType = ToolsLibraryType.system;
    

    /**
     * 调用工具
     * @param context 工作流上下文
     * @param toolName 工具名称
     * @param args 工具参数
     * @returns 工具执行结果
     */
    async call(context: ToolCallContext, args: Map<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === context.toolName);
        if (!tool) {
            throw new Error(`在库 ${this.name} 中未找到工具: ${context.toolName}`);
        }
        return tool.execute(context, args);
    }
}

export class ToolsManager implements IToolsManager {

    /**
     * 工具列表
     */
    public tools: ITools[] = [];

    /**
     * 工具库
     */
    public toolLibrarys: IToolsLibrary[] = [];

    /**
     * 禁用的工具名称列表（内存缓存）
     */
    public disabledTools: string[] = [];

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger: ILogger | undefined;

    /**
     * MCP管理器
     */
    private mcpManager : McpManager | undefined;
    /**
     * 环境变量管理器
     */
    @autoWired(envManagerId)
    private envManager: IProcessEnvManager | undefined;

    /**
     * 配置文件
     */
    @autoWired(powerClawConfigId)
    private config: IPowerClawConfig | undefined;

    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    private skillManager: ISkillManager | undefined;

    /**
     * 代理管理器
     */
    @autoWired(agentManagerId)
    private agentManager: IAgentManager | undefined;

    /**
     * 知识库管理器
     */
    @autoWired(knowledgeManagerId)
    private knowledgeManager: IKnowledgeManager | undefined;

    /**
     * 页面路由管理器
     */
    @autoWired(pageRouterManagerId)
    private pageRouterManager: IPageRouterManager | undefined;
    
    /**
     * 智能体记忆系统
     */
    @autoWired(agentMemorySystemId)
    private agentMemorySystem: IAgentMemorySystem | undefined;

    /**
     * 任务管理器
     */
    @autoWired(tasksManagerId)
    private taskManager: ITaskManager | undefined;

    /**
     * 操作锁
     */
    private operationLock: Promise<void> | undefined = Promise.resolve();

    /**
     * 智能体和技能管理库
     */
    private agentAndSkillsLib : AgentAndSkillsManagerLibrary | undefined;

    /**
     * 
     * 添加工具库
     * @param toolLibrary 工具库
     */
    private addToolLibrary(toolLibrary: IToolsLibrary) {
        this.toolLibrarys.push(toolLibrary);
        this.tools.push(...toolLibrary.tools);
    }

    /**
     * 删除工具库
     * @param toolLibrary 工具库
     */
    private removeToolLibrary(toolLibrary: IToolsLibrary) {
        this.toolLibrarys = this.toolLibrarys.filter(t => t !== toolLibrary);
        this.tools = this.tools.filter(t => !toolLibrary.tools.includes(t));
    }

    async loadToolsToMemory(): Promise<void> {
        try {
            // 加载内置工具库
            this.addToolLibrary(new FileOperatorToolLibrary());
            this.addToolLibrary(new EnvManagerToolLibrary(this.envManager!));

            // 赋值特殊工具到字段中，不放入 tools 数组
            this.agentAndSkillsLib = new AgentAndSkillsManagerLibrary(this.skillManager!, 
                this.agentManager!, 
                this.knowledgeManager!, 
                this, this.logger!, 
                this.agentMemorySystem!);
            this.tools.push(...this.agentAndSkillsLib.tools);

            // 加载静态页面管理工具库
            this.addToolLibrary(new StaticPageManagerLibrary(this.pageRouterManager!));
            this.addToolLibrary(new CronTaskToolLibrary(this.taskManager!));

            // 加载其他工具库
            const toolsDir = path.join(this.config!.rootDir, 'tools');
            const dirExists = await fs.access(toolsDir).then(() => true).catch(() => false);
            if (!dirExists) {
                await fs.mkdir(toolsDir, { recursive: true });
                this.logger?.info(`创建工具目录: ${toolsDir}`);
            }

            // 读取工具库目录
            const toolLibraryDirs = await fs.readdir(toolsDir, { withFileTypes: true });
            this.logger?.info(`在 ${toolsDir} 中找到 ${toolLibraryDirs.length} 个工具库`);

            for (const dir of toolLibraryDirs) {
                if (dir.isDirectory()) {
                    const toolLibraryPath = path.join(toolsDir, dir.name);
                    const toolsJsonPath = path.join(toolLibraryPath, 'tools.json');

                    // 检查 tools.json 文件是否存在
                    const toolsJsonExists = await fs.access(toolsJsonPath).then(() => true).catch(() => false);
                    if (!toolsJsonExists) {
                        this.logger?.warn(`在 ${toolLibraryPath} 中未找到 tools.json`);
                        continue;
                    }

                    // 读取 tools.json 文件
                    const toolsJsonContent = await fs.readFile(toolsJsonPath, 'utf-8');
                    const toolsConfig = JSON.parse(toolsJsonContent);

                    // 创建工具库实例
                    const toolLibrary = new ToolsLibrary(
                        toolsConfig.name || dir.name,
                        toolsConfig.describe || ''
                    );

                    // 加载工具
                    if (toolsConfig.tools && Array.isArray(toolsConfig.tools)) {
                        for (const toolConfig of toolsConfig.tools) {
                            // 构建完整的脚本路径
                            const scriptPath = path.join(toolLibraryPath, toolConfig.path);
                            const scriptExists = await fs.access(scriptPath).then(() => true).catch(() => false);
                            if (!scriptExists) {
                                this.logger?.warn(`工具脚本不存在: ${scriptPath}`);
                                continue;
                            }

                            // 创建工具实例
                            const tool = await Tool.create({
                                ...toolConfig,
                                path: scriptPath
                            }, toolLibrary);

                            // 添加到工具列表
                            this.tools.push(tool);
                            // 添加到工具库
                            toolLibrary.tools.push(tool);
                        }
                    }

                    // 添加到工具库列表
                    this.toolLibrarys.push(toolLibrary);
                }
            }

            this.logger?.info(`从 ${this.toolLibrarys.length} 个库中加载了 ${this.tools.length} 个工具`);

            // 开始加载所有 mcps 服务
            this.logger?.info(`正在加载 MCP 服务...`);
            this.mcpManager = new McpManager(this.config!, this.logger!, this.envManager!);
            await this.mcpManager.loadServices();
            this.logger?.info(`MCP 服务加载成功`);
            const libiarys = this.mcpManager.getToolLibrarys();
            libiarys.forEach(lib => this.addToolLibrary(lib));
            this.logger?.info(`从 ${this.toolLibrarys.length} 个库中加载了 ${this.tools.length} 个工具`);

            // 读取 tools.json 配置文件，处理禁用的工具
            const toolsJsonPath = path.join(toolsDir, 'tools.json');
            try {
                // 检查文件是否存在，不存在则创建
                const fileExists = await fs.access(toolsJsonPath).then(() => true).catch(() => false);
                if (!fileExists) {
                    const emptyConfig = { disabledTools: [] };
                    await fs.writeFile(toolsJsonPath, JSON.stringify(emptyConfig, null, 2), 'utf8');
                    this.logger?.info(`创建空配置文件: ${toolsJsonPath}`);
                }

                const toolsJsonContent = await fs.readFile(toolsJsonPath, 'utf8');
                const toolsConfig = JSON.parse(toolsJsonContent);

                // 缓存禁用列表到内存
                if (toolsConfig.disabledTools && Array.isArray(toolsConfig.disabledTools)) {
                    this.disabledTools = [...toolsConfig.disabledTools];

                    // 设置工具的 isEnabled 状态
                    for (const disabledToolName of this.disabledTools) {
                        const tool = this.tools.find(t => t.name === disabledToolName);
                        if (tool) {
                            tool.isEnabled = false;
                            this.logger?.info(`Tool ${disabledToolName} 已被禁用`);
                        }
                    }
                } else {
                    this.disabledTools = [];
                }
            } catch (error) {
                // 如果文件不存在或解析失败，不影响加载流程
                this.logger?.info(`未找到或无法解析 tools/tools.json: ${error}`);
                this.disabledTools = [];
            }

        } catch (error) {
            this.logger?.error(`加载工具失败: ${JSON.stringify(error)}`);
        }
    }

    /**
     * 添加工具库
     */
    public pushToolLibrary(library: IToolsLibrary): void {
        this.toolLibrarys.push(library);
        this.tools.push(... library.tools);
    }

    /**
     * 加载工具
     */
    async getTool(toolName: string): Promise<ITools | undefined> {
        return this.tools.find(t => t.name === toolName);
    }

    getEnabledTools(): ITools[] {
        return this.tools.filter(tool => tool.isEnabled);
    }

    /**
     * 执行工具
     * @param toolName 工具名称
     * @param args 工具参数
     * @returns 工具执行结果
     */
    public async executeTool(context: ToolCallContext, args: Map<string, any>): Promise<string> {
        const tool = await this.getTool(context.toolName);
        if (!tool) {
            throw new Error(`未找到工具: ${context.toolName}`);
        }
        return tool.execute(context, args);
    }

    private async modifyState(toolName: string, isEnabled: boolean) : Promise<void> {
        return this.withLock(async () => {
            // 查找工具
            const tool = this.tools.find(t => t.name === toolName);
            if (!tool) {
                throw new Error(`Tool not found: ${toolName}`);
            }

            // 设置为禁用状态
            tool.isEnabled = isEnabled;

            // 添加到内存缓存的禁用列表（去重）
            if (!this.disabledTools.includes(toolName)) {
                this.disabledTools.push(toolName);
            }

            // 更新配置文件
            const toolsDir = path.join(this.config!.rootDir, 'tools');
            const toolsJsonPath = path.join(toolsDir, 'tools.json');

            // 使用内存中的禁用列表更新配置文件
            const toolsConfig = {
                disabledTools: this.disabledTools
            };

            // 写回文件
            await fs.writeFile(toolsJsonPath, JSON.stringify(toolsConfig, null, 2), 'utf8');
            this.logger?.info(`Tool ${toolName} 已被禁用并更新配置文件`);
        });

    }

    async disableTool(toolName: string): Promise<void> {
        await this.modifyState(toolName, false);
    }

    async enableTool(toolName: string): Promise<void> {
        await this.modifyState(toolName, true);
    }

    /**
     * 使用锁执行操作，保证线程安全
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

    public async getTools(agent: IAgent): Promise<ITools[]> {
        let targetTools : ITools[] = [];
        // 如果允许调用所有工具，返回所有启用的工具
        if(agent.allowAllTools) {
            targetTools = [...this.getEnabledTools()];
        }

        // 如果有配置工具列表，添加到目标工具列表
        if(agent.tools) {
            await Promise.all(agent.tools.map(async (toolName) => {
                const tool = await this.getTool(toolName);
                if(tool) {
                    targetTools.push(tool);
                }
            }))
        }

        // 如果有技能列表，添加加载和卸载技能的工具
        if(agent.skills && agent.skills.length > 0) {
            targetTools.push(this.agentAndSkillsLib!.loadSkill);
            targetTools.push(this.agentAndSkillsLib!.unloadSkill);
            targetTools.push(this.agentAndSkillsLib!.loadSkillResource);
            targetTools.push(this.agentAndSkillsLib!.loadSkillScript);
        }

        // 如果有子智能体，添加运行子智能体的工具
        if((agent.allowAllAgents && agent.allowAllAgents) || (agent.subAgents && agent.subAgents.length > 0)) {
            targetTools.push(this.agentAndSkillsLib!.runAgent);
        }

        // 如果有知识库，添加加载知识库的工具
        if(agent.knowledgeIds && agent.knowledgeIds.length > 0) {
            targetTools.push(this.agentAndSkillsLib!.loadAgentKnowledge);
        }
        // 工具
        targetTools.push(this.agentAndSkillsLib!.saveNoteBook);
        targetTools.push(this.agentAndSkillsLib!.readNoteBook);
        targetTools.push(this.agentAndSkillsLib!.readNodeBookIndexContent);
        targetTools.push(this.agentAndSkillsLib!.saveUserPreferenceMemory);
        targetTools.push(this.agentAndSkillsLib!.readFactMemory);
        targetTools.push(this.agentAndSkillsLib!.saveFactMemory);

        return targetTools;
    }

    /**
     * 获取所有MCP工具库
     */
    getMcpToolsLibrarys(): IMcpToolsLibrary[] {
        return this.mcpManager!.getToolLibrarys();
    }

    /**
     * 添加 MCP 客户端
     */
    public async appendMcpClient(client: MCPClientConfig): Promise<IMcpToolsLibrary | undefined> {
        const res = await this.mcpManager!.addService(client);
        if(res) {
            this.addToolLibrary(res);
        }
        return res;
    }

    /**
     * 更新 MCP 服务配置
     */
    public updateMcpClient(name: string, config: MCPClientConfig): Promise<{ success: boolean; error?: string }> {
        return this.mcpManager!.updateService(name, config);
    }

    /**
     * 删除 MCP 服务
     */
    public async removeMcpClient(name: string): Promise<IMcpToolsLibrary | undefined> {
        const res = await this.mcpManager!.removeService(name);
        if(res) {
            this.removeToolLibrary(res);
        }
        return res;
    }

    /**
     * 获取 MCP 服务状态
     */
    public getMcpClientStatus(name: string): { connected: boolean; error?: string } {
        return this.mcpManager!.getServiceStatus(name);
    }

    /**
     * 获取所有 MCP 服务状态
     */
    public getAllMcpClientStatus(): Record<string, { connected: boolean; error?: string }> {
        return this.mcpManager!.getAllServiceStatus();
    }

    /**
     * 获取所有 MCP 服务（包含配置和状态）
     */
    public getAllMcpServices(): Promise<Array<{ name: string; config: MCPClientConfig; status: { connected: boolean; error?: string } }>> {
        return this.mcpManager!.getAllServices();
    }
}
