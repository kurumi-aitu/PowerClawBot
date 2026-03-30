import * as path from 'path';
import * as fs from 'fs';
import { agentManagerId, IAgentManager, ILogger, IMessageChannel, IWorkflowPromptContext, IWorkflowPromptContextManager, loggerId, MessageSession, PowerClawConfig, powerClawConfigId, workflowPromptContextId } from '@xyxandwxx/common';
import { WorkflowMessageContext } from './WorkflowMessageContext';
import { autoWired, standaloneService } from '@xyxandwxx/autofac';


export class WorkflowPromptContextManager implements IWorkflowPromptContextManager {

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;
    /**
     * 智能体管理器
     */
    @autoWired(agentManagerId)
    private agentManager : IAgentManager | undefined;


    public async createContext(session: MessageSession, messageChannel: IMessageChannel): Promise<IWorkflowPromptContext> {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始创建工作流上下文，sessionId: ${session.sessionId}, messageId: ${session.messageId}`);

        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', session.messageId);
        const contextFile = path.join(contextDir, 'context.json');
        this.logger?.debug(`[WorkflowPromptContextManager] 上下文文件路径: ${contextFile}`);

        // 获取工作流上下文实例
        this.logger?.debug(`[WorkflowPromptContextManager] 开始获取工作流上下文实例`);
        const buildContext: IWorkflowPromptContext = standaloneService.get(workflowPromptContextId);

        // 检查上下文是否存在
        if (fs.existsSync(contextFile)) {
            this.logger?.debug(`[WorkflowPromptContextManager] 发现已存在的上下文文件，加载中...`);
            // 加载上下文
            const contextData = JSON.parse(fs.readFileSync(contextFile, 'utf8'));
            // 只加载必要的字段
            buildContext.systemPrompt = contextData.systemPrompt;
            buildContext.messages = contextData.messages;
            buildContext.workspaceDir = contextData.workspaceDir;
            this.logger?.debug(`[WorkflowPromptContextManager] 上下文加载完成，历史消息数量: ${buildContext.messages?.length || 0}`);
        } else {
            this.logger?.debug(`[WorkflowPromptContextManager] 未找到已存在的上下文文件，创建新上下文`);
            // 如果不存在，创建新的上下文
            buildContext.workspaceDir = path.join(this.config!.rootDir, 'workspace', session.messageId);
            this.logger?.debug(`[WorkflowPromptContextManager] 工作空间目录: ${buildContext.workspaceDir}`);
        }

        // 设置必要的字段
        buildContext.session = session;
        buildContext.messageChannel = messageChannel;
        buildContext.startTime = Date.now();
        buildContext.endTime = 0;
        buildContext.useModels = this.config?.useModelContext;

        this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文创建完成`);
        return buildContext;
    }


    public async saveContext(context: IWorkflowPromptContext): Promise<void> {
        this.logger?.debug(`[WorkflowPromptContextManager] 开始保存工作流上下文，sessionId: ${context.session?.sessionId}`);

        // 上下文保存目录
        const contextDir = path.join(this.config!.rootDir, 'workflow_contexts', context.session?.sessionId || '');
        const contextFile = path.join(contextDir, 'context.json');
        const statsFile = path.join(contextDir, 'statistics.json');
        this.logger?.debug(`[WorkflowPromptContextManager] 上下文保存路径: ${contextFile}`);

        // 确保目录存在
        if (!fs.existsSync(contextDir)) {
            this.logger?.debug(`[WorkflowPromptContextManager] 目录不存在，创建目录: ${contextDir}`);
            fs.mkdirSync(contextDir, { recursive: true });
        }

        // 构建要保存的上下文数据（只保存必要的字段）
        const contextData = {
            systemPrompt: context.systemPrompt,
            messages: context.messages,
            workspaceDir: context.workspaceDir,
        };

        this.logger?.debug(`[WorkflowPromptContextManager] 保存上下文数据，消息数量: ${context.messages?.length || 0}`);
        // 保存上下文
        fs.writeFileSync(contextFile, JSON.stringify(contextData, null, 2), 'utf8');

        // 构建统计信息
        const statistics = {
            executionTime: context.endTime > 0 ? context.endTime - context.startTime : 0,
            tokenCount: context.tokens || 0,
            success: context.success !== false,
            // 其他统计信息
            timestamp: Date.now()
        };

        this.logger?.debug(`[WorkflowPromptContextManager] 保存统计信息，执行时间: ${statistics.executionTime}ms, token数量: ${statistics.tokenCount}`);
        // 保存统计信息
        fs.writeFileSync(statsFile, JSON.stringify(statistics, null, 2), 'utf8');
        this.logger?.debug(`[WorkflowPromptContextManager] 工作流上下文保存完成`);
    }
 
}

