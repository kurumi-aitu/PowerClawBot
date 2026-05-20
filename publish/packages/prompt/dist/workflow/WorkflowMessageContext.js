var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import 'reflect-metadata';
import { skillManagerId, agentManagerId, toolsManagerId, agentBuildMessageContextId, WorkflowState,
// agentBuildMessageContextId
 } from '@xyxandwxx/common';
import path from 'path';
import { paramInject, standaloneService } from '@xyxandwxx/autofac';
import fs from 'fs';
/**
 * 工作流消息上下文
 */
let WorkflowMessageContext = class WorkflowMessageContext {
    skillManager;
    toolsManager;
    agentManager;
    /**
     * 运行的消息类型
     */
    runMessageAsType;
    /**
     * 是否成功
     */
    success = true;
    /**
     * 令牌数
     */
    tokens;
    /**
     * 标题
     */
    title;
    /**
     * 用户名
     */
    username;
    /**
     * 开始时间
     */
    startTime = Date.now();
    /**
     * 模型的使用情况
     */
    usedModels = new Map();
    /**
     * 结束时间
     */
    endTime = Date.now();
    /**
     * 消息会话
     */
    session;
    /**
     * 工作空间目录
     */
    workspaceDir = '';
    /**
     * 消息通道
     */
    messageChannel;
    /**
     * 参与本次工作流的所有 agent 上下文
     */
    agentContexts = [];
    /**
     * 工作流栈
     */
    stack = [];
    /**
     * 工作流状态
     */
    state = WorkflowState.Terminated;
    constructor(skillManager, toolsManager, agentManager) {
        this.skillManager = skillManager;
        this.toolsManager = toolsManager;
        this.agentManager = agentManager;
    }
    /**
     * 智能体组列表
     */
    agentGroups = [];
    /**
     * 追加智能体组
     * @param agentGroupName 智能体组名称
     */
    appendAgentGroup(agentGroupName) {
        if (this.agentGroups.includes(agentGroupName)) {
            return;
        }
        this.agentGroups.push(agentGroupName);
    }
    /**
     * 推送智能体到工作流栈
     * @param agent  智能体
     * @param toolCallId 工具调用ID
     * @param newMessage 新消息
     * @param fromAgent 是从哪个agent 调度过来的，如果 undefined 就是用户直接调度的
     */
    pushAgentActionStack(action, message) {
        const index = this.stack.length;
        this.stack.push({
            action, message, isStart: false, index
        });
        return true;
    }
    peekAgentStack() {
        return this.stack[this.stack.length - 1];
    }
    /**
     * 弹出工作流栈顶部的智能体
     * @returns 智能体
     */
    popAgentStack() {
        return this.stack.pop();
    }
    /**
     * 追加模型使用情况
     * @param modelId 模型ID
     * @param usage 模型使用情况
     */
    appendModelUsage(modelId, usage) {
        let usageTokens = this.usedModels.get(modelId);
        if (!usageTokens) {
            usageTokens = {
                promptTokens: 0,
                completionTokens: 0,
                totalTokens: 0,
                cacheTokens: 0,
            };
            this.usedModels.set(modelId, usageTokens);
        }
        usageTokens.promptTokens += usage.promptTokens || 0;
        usageTokens.completionTokens += usage.completionTokens || 0;
        usageTokens.totalTokens += usage.totalTokens || 0;
        usageTokens.cacheTokens += usage.cacheTokens || 0;
    }
    /**
     * 获取当前可以使用的智能体列表
     */
    getAgents() {
        return this.agentManager?.agents || [];
    }
    /**
     * 获取当前可以使用的技能列表
     */
    getSkills() {
        return this.skillManager?.skills || [];
    }
    /**
     * 获取当前可以使用的工具列表
     */
    getTools() {
        return this.toolsManager?.tools || [];
    }
    /**
     * 加载智能体上下文
     * @param agentName 智能体名称（可选，如果未提供则使用第一个可用的智能体）
     * @returns 智能体上下文
     */
    async loadAgentContext(agentName) {
        // 如果已经存在该智能体的上下文，直接返回
        if (agentName) {
            const existingContext = this.agentContexts.find(ac => ac.agent?.name === agentName);
            if (existingContext) {
                return existingContext;
            }
        }
        // 创建新的智能体上下文
        let agent;
        if (agentName) {
            // 根据名称获取智能体
            agent = await this.agentManager.getAgent(agentName) || await this.agentManager.getAgent('main');
        }
        else {
            agent = await this.agentManager.getAgent('main');
        }
        if (!agent) {
            throw new Error(`未找到智能体: ${agentName}`);
        }
        const agentContext = standaloneService.get(agentBuildMessageContextId);
        agentContext.agent = agent;
        agentContext.workflowPromptContext = this;
        agentContext.session = this.session;
        agentContext.startTime = Date.now();
        agentContext.endTime = 0;
        // 设置工作空间目录
        agentContext.workspaceDir = path.join(this.workspaceDir, agent.name);
        fs.mkdirSync(agentContext.workspaceDir, { recursive: true });
        // 添加到上下文列表
        this.agentContexts.push(agentContext);
        return agentContext;
    }
};
WorkflowMessageContext = __decorate([
    __param(0, paramInject(skillManagerId)),
    __param(1, paramInject(toolsManagerId)),
    __param(2, paramInject(agentManagerId)),
    __metadata("design:paramtypes", [Object, Object, Object])
], WorkflowMessageContext);
export { WorkflowMessageContext };
