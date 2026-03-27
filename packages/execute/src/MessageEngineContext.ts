import 'reflect-metadata';
import { ILogger, IMessageChannel, IMessageEngineContext, IModel, IWorkflowPromptContext, IWorkflowPromptContextManager, loggerId, MessageSession, modelId, PowerClawConfig, powerClawConfigId, workflowPromptContextId, workflowPromptContextManagerId } from "@xyxandwxx/common";
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import path from "node:path";

export class MessageEngineContext implements IMessageEngineContext {
    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;
    /**
     * 工作流上下文管理器
     */
    @autoWired(workflowPromptContextManagerId)
    private workflowContextManager : IWorkflowPromptContextManager | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

    /**
     * 运行消息引擎
     */
    async run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void> {
        console.log(`[standaloneService] : ${JSON.stringify(standaloneService)}`);
        this.logger?.info(`[MessageEngineContext] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);

        // 获取工作流上下文管理器
        this.logger?.info(`[MessageEngineContext] 开始创建工作流上下文`);
        const buildContext : IWorkflowPromptContext = await this.workflowContextManager!.createContext(session, messageChannel);
        this.logger?.info(`[MessageEngineContext] 工作流上下文创建成功`);

        // 获取模型
        this.logger?.info(`[MessageEngineContext] 开始获取模型实例`);
        const model : IModel = standaloneService.get(modelId);
        this.logger?.info(`[MessageEngineContext] 模型实例获取成功`);

        // 调用模型聊天方法
        this.logger?.info(`[MessageEngineContext] 开始调用模型chat方法`);
        await model.chat(buildContext);
        this.logger?.info(`[MessageEngineContext] 模型chat方法执行完成`);

        // 保存上下文
        this.logger?.info(`[MessageEngineContext] 开始保存工作流上下文`);
        await this.workflowContextManager?.saveContext(buildContext);
        this.logger?.info(`[MessageEngineContext] 工作流上下文保存完成，消息引擎运行结束`);
    }
}

