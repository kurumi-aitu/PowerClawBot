import * as path from 'path';
import * as fs from 'fs';
import {
    // agentBuildMessageContextId,
     agentManagerId, IAgentBuildMessageContext, IAgentManager, ILogger, IMessageChannel, ISkillManager, IToolsManager,
      loggerId, MessageSession, IPowerClawConfig, powerClawConfigId, skillManagerId, toolsManagerId,
    //  workflowPromptContextId,
     IWorkflowPromptContextManager,
     agentBuildMessageContextId, CallUsage, WorkflowContextHistoryHeader,
     IUserWorkflowSessionContext,
     userWorkflowSessionContextId} from '@xyxandwxx/common';
import { autoWired, standaloneService } from '@xyxandwxx/autofac';
import { ContextCache } from './ContextCache.js';


export class WorkflowPromptContextManager implements IWorkflowPromptContextManager {
    async saveAgentContext(agentContext: IAgentBuildMessageContext): Promise<void> {
        if (!agentContext.agent) {
            this.logger?.warn(`[WorkflowPromptContextManager] 保存智能体上下文失败：智能体为空`);
            return;
        }

        const agentName = agentContext.agent.name;
        const sessionId = agentContext.userSessionContext?.sessionId || agentContext.session?.sessionId;
        if (!sessionId) {
            this.logger?.warn(`[WorkflowPromptContextManager] 保存智能体上下文失败：sessionId 为空，智能体: ${agentName}`);
            return;
        }

        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', sessionId);
        if (!fs.existsSync(contextDir)) {
            fs.mkdirSync(contextDir, { recursive: true });
        }

        const agentFile = path.join(contextDir, `${agentName}.json`);

        const agentData = {
            messages: agentContext.messages,
            tokens: agentContext.tokens || 0,
            startTime: agentContext.startTime,
            endTime: agentContext.endTime,
            workspaceDir: agentContext.workspaceDir,
            skillName: agentContext.skill ? agentContext.skill.name : null,
            tokensUsage: agentContext.tokensUsage || null,
            toolUsage: agentContext.toolUsage ? {
                totals: agentContext.toolUsage.totals,
                success: Object.fromEntries(agentContext.toolUsage.success),
                fail: Object.fromEntries(agentContext.toolUsage.fail)
            } : null,
            skillUsage: agentContext.skillUsage ? {
                totals: agentContext.skillUsage.totals,
                success: Object.fromEntries(agentContext.skillUsage.success),
                fail: Object.fromEntries(agentContext.skillUsage.fail)
            } : null
        };

        this.logger?.debug(`[WorkflowPromptContextManager] 保存智能体上下文: ${agentName}, sessionId: ${sessionId}, 消息数量: ${agentContext.messages.length}`);
        fs.writeFileSync(agentFile, JSON.stringify(agentData, null, 2), 'utf8');
    }

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : IPowerClawConfig | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

    /**
     * 上下文缓存
     */
    private contextCache: ContextCache = new ContextCache();
    /**
     * 智能体管理器
     */
    @autoWired(agentManagerId)
    private agentManager : IAgentManager | undefined;

    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    private skillManager : ISkillManager | undefined;


    public async createContext(username: string): Promise<IUserWorkflowSessionContext> {
        const sessionId = `${username}-${Date.now()}`;
        this.logger?.debug(`[WorkflowPromptContextManager] 开始创建工作流上下文，sessionId: ${sessionId}`);

        // 尝试加载已存在的上下文
        const existingContext = await this.loadContext(sessionId);

        let buildContext: IUserWorkflowSessionContext;

        if (existingContext) {
            this.logger?.debug(`[WorkflowPromptContextManager] 加载已存在的上下文成功`);
            buildContext = existingContext;
            // 更新 session
            buildContext.sessionId = sessionId;
        } else {
            // 获取工作流上下文实例
            buildContext = standaloneService.get<IUserWorkflowSessionContext>(userWorkflowSessionContextId);

            // 设置工作空间目录
            buildContext.workspaceDir = path.join(this.config!.rootDir, 'workflow_contexts', sessionId, 'workspace');
            fs.mkdirSync(buildContext.workspaceDir, { recursive: true });

            // 设置必要的字段
            buildContext.sessionId = sessionId;
            buildContext.startTime = Date.now();
            // 从 sessionId 中提取用户名
            buildContext.username = username;
        }
        return buildContext;
    }

    public async loadContext(sessionId: string): Promise<IUserWorkflowSessionContext | undefined> {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始加载工作流上下文，sessionId: ${sessionId}`);

        // 先查缓存
        const cachedContext = this.contextCache.get(sessionId);
        if (cachedContext) {
            return cachedContext;
        }

        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', sessionId);
        const contextFile = path.join(contextDir, 'context.json');

        // 检查上下文文件是否存在
        if (!fs.existsSync(contextFile)) {
            this.logger?.debug(`[WorkflowPromptContextManager] 上下文文件不存在: ${contextFile}`);
            return undefined;
        }

        try {
            // 读取主上下文文件
            this.logger?.debug(`[WorkflowPromptContextManager] 读取上下文文件: ${contextFile}`);
            const contextData = JSON.parse(fs.readFileSync(contextFile, 'utf8'));

            // 创建工作流上下文实例
            const buildContext: IUserWorkflowSessionContext = standaloneService.get<IUserWorkflowSessionContext>(userWorkflowSessionContextId);

            // 设置基本字段
            buildContext.workspaceDir = contextData.workspaceDir;
            buildContext.startTime = contextData.startTime;
            buildContext.tokens = contextData.tokens;
            buildContext.username = contextData.username; // 加载用户名
            buildContext.title = contextData.title; // 加载标题
            buildContext.agentGroups = contextData.agentGroups || [];
            buildContext.issureBoardExecuteStack = contextData.issureBoardExecuteStack || {};
            buildContext.issureBoardMessageQueue = contextData.issureBoardMessageQueue || {};
            buildContext.issureBoards = contextData.issureBoards || [];
            buildContext.runAgentOrGroupMessageQueue = contextData.runAgentOrGroupMessageQueue || {};
            buildContext.runAgentOrGroupMessageStack = contextData.runAgentOrGroupMessageStack || [];
            buildContext.sessionId = sessionId;
            buildContext.usedModels = new Map(Object.entries(contextData.usedModels || {}));

            // 加载各个智能体的上下文
            const agentNames: string[] = contextData.agentNames || [];
            this.logger?.debug(`[WorkflowPromptContextManager] 需要加载 ${agentNames.length} 个智能体上下文`);

            for (const agentName of agentNames) {
                const agentFile = path.join(contextDir, `${agentName}.json`);
                if (!fs.existsSync(agentFile)) {
                    this.logger?.warn(`[WorkflowPromptContextManager] 智能体上下文文件不存在: ${agentFile}`);
                    continue;
                }

                try {
                    // 读取智能体上下文文件
                    const agentData = JSON.parse(fs.readFileSync(agentFile, 'utf8'));

                    // 从 agentManager 获取 IAgent 实例
                    const agent = await this.agentManager!.getAgent(agentName);

                    // 创建 AgentBuildMessageContext
                    const agentContext = standaloneService.get<IAgentBuildMessageContext>(agentBuildMessageContextId);
                    agentContext.agent = agent;
                    agentContext.userSessionContext = buildContext;
                    agentContext.messages = agentData.messages || [];
                    agentContext.tokens = agentData.tokens;
                    agentContext.startTime = agentData.startTime;
                    agentContext.endTime = agentData.endTime;
                    agentContext.workspaceDir = agentData.workspaceDir;
                    agentContext.tokensUsage = agentData.tokensUsage || undefined;

                    // 恢复工具调用统计
                    if (agentData.toolUsage) {
                        const toolUsage = new CallUsage();
                        toolUsage.totals = agentData.toolUsage.totals || 0;
                        toolUsage.success = new Map(Object.entries(agentData.toolUsage.success || {}));
                        toolUsage.fail = new Map(Object.entries(agentData.toolUsage.fail || {}));
                        agentContext.toolUsage = toolUsage;
                    }

                    // 恢复技能调用统计
                    if (agentData.skillUsage) {
                        const skillUsage = new CallUsage();
                        skillUsage.totals = agentData.skillUsage.totals || 0;
                        skillUsage.success = new Map(Object.entries(agentData.skillUsage.success || {}));
                        skillUsage.fail = new Map(Object.entries(agentData.skillUsage.fail || {}));
                        agentContext.skillUsage = skillUsage;
                    }

                    // 如果有技能名称，加载技能
                    if (agentData.skillName) {
                        agentContext.skill = await this.skillManager!.getSkill(agentData.skillName);
                    }

                    buildContext.agentContexts.push(agentContext);
                } catch (error) {
                    this.logger?.error(`[WorkflowPromptContextManager] 加载智能体上下文失败: ${agentName}, 错误: ${error}`);
                }
            }

            this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文加载完成，智能体数量: ${buildContext.agentContexts.length}`);
            // 存入缓存
            const username = this.extractUsernameFromSessionId(sessionId);
            this.contextCache.set(sessionId, buildContext, username);

            return buildContext;
        } catch (error) {
            this.logger?.error(`[WorkflowPromptContextManager] 加载工作流上下文失败: ${error}`);
            return undefined;
        }
    }

    /**
     * 获取工作流上下文
     * @param sessionId 会话ID
     * @returns 工作流上下文实例或 null
     */
    public async getContext(sessionId: string): Promise<IUserWorkflowSessionContext | undefined> {
        return await this.loadContext(sessionId);
    }

    /**
     * 保存工作流上下文
     * @param context 工作流上下文实例
     */
    public async saveContext(context: IUserWorkflowSessionContext): Promise<void> {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始保存工作流上下文，sessionId: ${context.sessionId}`);

        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', context.sessionId);
        const contextFile = path.join(contextDir, 'context.json');
        this.logger?.debug(`[WorkflowPromptContextManager] 上下文保存路径: ${contextFile}`);

        // 确保目录存在
        if (!fs.existsSync(contextDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] 目录不存在，创建目录: ${contextDir}`);
            fs.mkdirSync(contextDir, { recursive: true });
        }

        // 构建要保存的主上下文数据
        const agentNames = context.agentContexts.filter(ac => ac.agent).map(ac => ac.agent!.name);
        const contextData = {
            agentNames: agentNames,
            workspaceDir: context.workspaceDir,
            startTime: context.startTime,
            tokens: context.tokens || 0,
            title: context.title, // 保存标题
            username: context.username, // 保存用户名
            agentGroups: context.agentGroups || [],
            // 保存问题看板相关数据
            issureBoardExecuteStack: context.issureBoardExecuteStack || {},
            issureBoardMessageQueue: context.issureBoardMessageQueue || {},
            issureBoards: context.issureBoards || [],
            // 保存运行智能体或群智能体相关数据
            runAgentOrGroupMessageQueue: context.runAgentOrGroupMessageQueue || {},
            runAgentOrGroupMessageStack: context.runAgentOrGroupMessageStack || [],
            // 保存模型使用情况
            usedModels: context.usedModels ? Object.fromEntries(context.usedModels) : {},
        };

        this.logger?.debug(`[WorkflowPromptContextManager] 保存主上下文数据，智能体数量: ${agentNames.length}`);
        // 保存主上下文
        fs.writeFileSync(contextFile, JSON.stringify(contextData, null, 2), 'utf8');

        // 保存每个智能体的上下文
        for (const agentContext of context.agentContexts) {
            const agentFile = path.join(contextDir, `${agentContext.agent!.name}.json`);

            // 构建智能体上下文数据
            const agentData = {
                messages: agentContext.messages,
                tokens: agentContext.tokens || 0,
                startTime: agentContext.startTime,
                endTime: agentContext.endTime,
                workspaceDir: agentContext.workspaceDir,
                skillName: agentContext.skill ? agentContext.skill.name : null,
                tokensUsage: agentContext.tokensUsage || null,
                toolUsage: agentContext.toolUsage ? {
                    totals: agentContext.toolUsage.totals,
                    success: Object.fromEntries(agentContext.toolUsage.success),
                    fail: Object.fromEntries(agentContext.toolUsage.fail)
                } : null,
                skillUsage: agentContext.skillUsage ? {
                    totals: agentContext.skillUsage.totals,
                    success: Object.fromEntries(agentContext.skillUsage.success),
                    fail: Object.fromEntries(agentContext.skillUsage.fail)
                } : null
            };

            this.logger?.debug(`[WorkflowPromptContextManager] 保存智能体上下文: ${agentContext.agent!.name}, 消息数量: ${agentContext.messages.length}`);
            fs.writeFileSync(agentFile, JSON.stringify(agentData, null, 2), 'utf8');
        }

        // 更新缓存
        const sessionId = context.sessionId;
        const username = this.extractUsernameFromSessionId(sessionId);
        this.contextCache.set(sessionId, context, username);
        this.logger?.debug(`[WorkflowPromptContextManager] 缓存已更新`);

        this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文保存完成`);
    }

    /**
     * 获取用户的最新会话 ID
     * @param username 用户名
     * @returns 最新的 sessionId，如果不存在则返回 undefined
     */
    public async getUserLatestSession(username: string): Promise<string | undefined> {
        this.logger?.debug(`[WorkflowPromptContextManager] 查找用户最新会话: ${username}`);

        const contextsDir = path.join(this.config!.rootDir, 'workflow_contexts');

        // 检查目录是否存在
        if (!fs.existsSync(contextsDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] workflow_contexts 目录不存在`);
            return undefined;
        }

        try {
            const entries = fs.readdirSync(contextsDir, { withFileTypes: true });

            let latestSessionId: string | undefined;
            let latestTimestamp = 0;

            for (const entry of entries) {
                if (entry.isDirectory() && entry.name.startsWith(username)) {
                    // 从目录名提取时间戳（格式：<username><timestamp>）
                    const match = entry.name.match(/^.+?(\d+)$/);
                    if (match) {
                        const timestamp = parseInt(match[1]);
                        if (timestamp > latestTimestamp) {
                            latestTimestamp = timestamp;
                            latestSessionId = entry.name;
                        }
                    }
                }
            }

            if (latestSessionId) {
                this.logger?.debug(`[WorkflowPromptContextManager] 找到最新会话: ${latestSessionId}`);
            } else {
                this.logger?.debug(`[WorkflowPromptContextManager] 未找到用户的会话`);
            }

            return latestSessionId;
        } catch (error) {
            this.logger?.error(`[WorkflowPromptContextManager] 查找最新会话失败: ${error}`);
            return undefined;
        }
    }

    /**
     * 从 sessionId 中提取用户名
     * sessionId 格式：<username><timestamp>
     * @param sessionId 会话 ID
     * @returns 用户名
     * @private
     */
    private extractUsernameFromSessionId(sessionId: string): string {
        // 从后往前找第一个非数字字符
        const match = sessionId.match(/^(.+?)(\d+)$/);
        return match ? match[1] : sessionId;
    }

    /**
     * 获取用户的会话历史记录
     * @param username 用户名
     * @returns 会话历史记录数组，按创建时间降序排列
     */
    public async getUserHistorySessions(username: string): Promise<WorkflowContextHistoryHeader[]> {
        this.logger?.debug(`[WorkflowPromptContextManager] 获取用户会话历史: ${username}`);

        const contextsDir = path.join(this.config!.rootDir, 'workflow_contexts');

        // 检查目录是否存在
        if (!fs.existsSync(contextsDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] workflow_contexts 目录不存在`);
            return [];
        }

        try {
            const entries = fs.readdirSync(contextsDir, { withFileTypes: true });
            const historySessions: WorkflowContextHistoryHeader[] = [];

            for (const entry of entries) {
                if (!entry.isDirectory()) {
                    continue;
                }

                const sessionId = entry.name;
                const contextFile = path.join(contextsDir, sessionId, 'context.json');

                // 检查 context.json 是否存在
                if (!fs.existsSync(contextFile)) {
                    this.logger?.debug(`[WorkflowPromptContextManager] 跳过无 context.json 的目录: ${sessionId}`);
                    continue;
                }

                try {
                    // 读取 context.json，只获取必要信息
                    const contextData = JSON.parse(fs.readFileSync(contextFile, 'utf8'));

                    let sessionUsername: string;
                    let timestamp: number;

                    // 判断是新版本还是老版本
                    if (contextData.username) {
                        // 新版本：直接从字段获取
                        sessionUsername = contextData.username;
                        timestamp = contextData.startTime || 0;
                    } else {
                        // 老版本：从文件夹名称中提取
                        // 格式：<username><创建时间戳>
                        const match = sessionId.match(/^(.+?)(\d+)$/);
                        if (!match) {
                            this.logger?.debug(`[WorkflowPromptContextManager] 无法解析 sessionId: ${sessionId}`);
                            continue;
                        }
                        sessionUsername = match[1];
                        timestamp = parseInt(match[2]);
                    }

                    // 只返回匹配用户名的会话
                    if (sessionUsername === username) {
                        historySessions.push({
                            sessionId,
                            username: sessionUsername,
                            timestamp,
                            title: contextData.title
                        });
                    }
                } catch (error) {
                    this.logger?.warn(`[WorkflowPromptContextManager] 读取会话上下文失败: ${sessionId}, 错误: ${error}`);
                }
            }

            // 按创建时间降序排列
            historySessions.sort((a, b) => b.timestamp - a.timestamp);

            this.logger?.debug(`[WorkflowPromptContextManager] 找到 ${historySessions.length} 个历史会话`);
            return historySessions;
        } catch (error) {
            this.logger?.error(`[WorkflowPromptContextManager] 获取会话历史失败: ${error}`);
            return [];
        }
    }

}

