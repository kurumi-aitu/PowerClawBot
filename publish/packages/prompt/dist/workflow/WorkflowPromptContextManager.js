var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import * as path from 'path';
import * as fs from 'fs';
import { 
// agentBuildMessageContextId,
agentManagerId, loggerId, powerClawConfigId, skillManagerId, workflowPromptContextId, agentBuildMessageContextId, CallUsage } from '@xyxandwxx/common';
import { autoWired, standaloneService } from '@xyxandwxx/autofac';
import { ContextCache } from './ContextCache.js';
export class WorkflowPromptContextManager {
    /**
     * 配置
     */
    config;
    /**
     * 日志记录器
     */
    logger;
    /**
     * 上下文缓存
     */
    contextCache = new ContextCache();
    /**
     * 智能体管理器
     */
    agentManager;
    /**
     * 技能管理器
     */
    skillManager;
    async createContext(session) {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始创建工作流上下文，sessionId: ${session.sessionId}`);
        // 尝试加载已存在的上下文
        const existingContext = await this.loadContext(session.sessionId);
        let buildContext;
        if (existingContext) {
            this.logger?.debug(`[WorkflowPromptContextManager] 加载已存在的上下文成功`);
            buildContext = existingContext;
            // 更新 session
            buildContext.session = session;
        }
        else {
            // 获取工作流上下文实例
            buildContext = standaloneService.get(workflowPromptContextId);
            // 设置工作空间目录
            buildContext.workspaceDir = path.join(this.config.rootDir, 'workflow_contexts', session.sessionId, 'workspace');
            fs.mkdirSync(buildContext.workspaceDir, { recursive: true });
            // 设置必要的字段
            buildContext.session = session;
            buildContext.startTime = Date.now();
            buildContext.endTime = 0;
            // 从 sessionId 中提取用户名
            buildContext.username = session.user.username;
        }
        buildContext.runMessageAsType = session.runMessageAsType;
        return buildContext;
    }
    async loadContext(sessionId) {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始加载工作流上下文，sessionId: ${sessionId}`);
        // 先查缓存
        const cachedContext = this.contextCache.get(sessionId);
        if (cachedContext) {
            return cachedContext;
        }
        // 上下文保存目录
        const contextDir = path.join(this.config.rootDir, 'workflow_contexts', sessionId);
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
            const buildContext = standaloneService.get(workflowPromptContextId);
            // 设置基本字段
            buildContext.workspaceDir = contextData.workspaceDir;
            buildContext.startTime = contextData.startTime;
            buildContext.endTime = contextData.endTime;
            buildContext.tokens = contextData.tokens;
            buildContext.username = contextData.username; // 加载用户名
            buildContext.title = contextData.title; // 加载标题
            buildContext.agentGroups = contextData.agentGroups || [];
            // 恢复执行堆栈
            if (contextData.stack) {
                buildContext.stack = contextData.stack;
                this.logger?.debug(`[WorkflowPromptContextManager] 恢复执行堆栈，堆栈深度: ${buildContext.stack.length}`);
            }
            // 恢复询问用户数据
            if (contextData.askUserData) {
                this.logger?.debug(`[WorkflowPromptContextManager] 恢复询问用户数据`);
            }
            // 加载各个智能体的上下文
            const agentNames = contextData.agentNames || [];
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
                    const agent = await this.agentManager.getAgent(agentName);
                    // 创建 AgentBuildMessageContext
                    const agentContext = standaloneService.get(agentBuildMessageContextId);
                    agentContext.agent = agent;
                    agentContext.workflowPromptContext = buildContext;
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
                        agentContext.skill = await this.skillManager.getSkill(agentData.skillName);
                    }
                    buildContext.agentContexts.push(agentContext);
                }
                catch (error) {
                    this.logger?.error(`[WorkflowPromptContextManager] 加载智能体上下文失败: ${agentName}, 错误: ${error}`);
                }
            }
            this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文加载完成，智能体数量: ${buildContext.agentContexts.length}`);
            // 存入缓存
            const username = this.extractUsernameFromSessionId(sessionId);
            this.contextCache.set(sessionId, buildContext, username);
            return buildContext;
        }
        catch (error) {
            this.logger?.error(`[WorkflowPromptContextManager] 加载工作流上下文失败: ${error}`);
            return undefined;
        }
    }
    /**
     * 获取工作流上下文
     * @param sessionId 会话ID
     * @returns 工作流上下文实例或 null
     */
    async getContext(sessionId) {
        return await this.loadContext(sessionId);
    }
    /**
     * 保存工作流上下文
     * @param context 工作流上下文实例
     */
    async saveContext(context) {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始保存工作流上下文，sessionId: ${context.session?.sessionId}`);
        // 上下文保存目录
        const contextDir = path.join(this.config.rootDir, 'workflow_contexts', context.session?.sessionId || '');
        const contextFile = path.join(contextDir, 'context.json');
        this.logger?.debug(`[WorkflowPromptContextManager] 上下文保存路径: ${contextFile}`);
        // 确保目录存在
        if (!fs.existsSync(contextDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] 目录不存在，创建目录: ${contextDir}`);
            fs.mkdirSync(contextDir, { recursive: true });
        }
        // 构建要保存的主上下文数据
        const agentNames = context.agentContexts.filter(ac => ac.agent).map(ac => ac.agent.name);
        const contextData = {
            agentNames: agentNames,
            workspaceDir: context.workspaceDir,
            startTime: context.startTime,
            endTime: context.endTime,
            tokens: context.tokens || 0,
            title: context.title, // 保存标题
            username: context.username, // 保存用户名
            // 保存执行堆栈
            stack: context.stack || [],
            agentGroups: context.agentGroups || []
        };
        this.logger?.debug(`[WorkflowPromptContextManager] 保存主上下文数据，智能体数量: ${agentNames.length}, 堆栈深度: ${contextData.stack.length}`);
        // 保存主上下文
        fs.writeFileSync(contextFile, JSON.stringify(contextData, null, 2), 'utf8');
        // 保存每个智能体的上下文
        for (const agentContext of context.agentContexts) {
            const agentFile = path.join(contextDir, `${agentContext.agent.name}.json`);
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
            this.logger?.debug(`[WorkflowPromptContextManager] 保存智能体上下文: ${agentContext.agent.name}, 消息数量: ${agentContext.messages.length}`);
            fs.writeFileSync(agentFile, JSON.stringify(agentData, null, 2), 'utf8');
        }
        // 更新缓存
        const sessionId = context.session?.sessionId || '';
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
    async getUserLatestSession(username) {
        this.logger?.debug(`[WorkflowPromptContextManager] 查找用户最新会话: ${username}`);
        const contextsDir = path.join(this.config.rootDir, 'workflow_contexts');
        // 检查目录是否存在
        if (!fs.existsSync(contextsDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] workflow_contexts 目录不存在`);
            return undefined;
        }
        try {
            const entries = fs.readdirSync(contextsDir, { withFileTypes: true });
            let latestSessionId;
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
            }
            else {
                this.logger?.debug(`[WorkflowPromptContextManager] 未找到用户的会话`);
            }
            return latestSessionId;
        }
        catch (error) {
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
    extractUsernameFromSessionId(sessionId) {
        // 从后往前找第一个非数字字符
        const match = sessionId.match(/^(.+?)(\d+)$/);
        return match ? match[1] : sessionId;
    }
    /**
     * 获取用户的会话历史记录
     * @param username 用户名
     * @returns 会话历史记录数组，按创建时间降序排列
     */
    async getUserHistorySessions(username) {
        this.logger?.debug(`[WorkflowPromptContextManager] 获取用户会话历史: ${username}`);
        const contextsDir = path.join(this.config.rootDir, 'workflow_contexts');
        // 检查目录是否存在
        if (!fs.existsSync(contextsDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] workflow_contexts 目录不存在`);
            return [];
        }
        try {
            const entries = fs.readdirSync(contextsDir, { withFileTypes: true });
            const historySessions = [];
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
                    let sessionUsername;
                    let timestamp;
                    // 判断是新版本还是老版本
                    if (contextData.username) {
                        // 新版本：直接从字段获取
                        sessionUsername = contextData.username;
                        timestamp = contextData.startTime || 0;
                    }
                    else {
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
                }
                catch (error) {
                    this.logger?.warn(`[WorkflowPromptContextManager] 读取会话上下文失败: ${sessionId}, 错误: ${error}`);
                }
            }
            // 按创建时间降序排列
            historySessions.sort((a, b) => b.timestamp - a.timestamp);
            this.logger?.debug(`[WorkflowPromptContextManager] 找到 ${historySessions.length} 个历史会话`);
            return historySessions;
        }
        catch (error) {
            this.logger?.error(`[WorkflowPromptContextManager] 获取会话历史失败: ${error}`);
            return [];
        }
    }
}
__decorate([
    autoWired(powerClawConfigId),
    __metadata("design:type", Object)
], WorkflowPromptContextManager.prototype, "config", void 0);
__decorate([
    autoWired(loggerId),
    __metadata("design:type", Object)
], WorkflowPromptContextManager.prototype, "logger", void 0);
__decorate([
    autoWired(agentManagerId),
    __metadata("design:type", Object)
], WorkflowPromptContextManager.prototype, "agentManager", void 0);
__decorate([
    autoWired(skillManagerId),
    __metadata("design:type", Object)
], WorkflowPromptContextManager.prototype, "skillManager", void 0);
