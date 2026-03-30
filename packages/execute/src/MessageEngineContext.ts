import 'reflect-metadata';
import { CommandMessage, ILogger, IMessageChannel, IMessageEngineContext, IModel, IWorkflowPromptContext, IWorkflowPromptContextManager, loggerId, MessageSession, modelId, PowerClawConfig, powerClawConfigId, workflowPromptContextId, workflowPromptContextManagerId } from "@xyxandwxx/common";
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
        this.logger?.debug(`[MessageEngineContext] 开始运行消息引擎，sessionId: ${session.sessionId}, from: ${session.from}`);

        // 获取工作流上下文管理器
        this.logger?.debug(`[MessageEngineContext] 开始创建工作流上下文`);
        const buildContext : IWorkflowPromptContext = await this.workflowContextManager!.createContext(session, messageChannel);
        this.logger?.debug(`[MessageEngineContext] 工作流上下文创建成功`);

        // 获取模型
        this.logger?.debug(`[MessageEngineContext] 开始获取模型实例`);
        const model : IModel = standaloneService.get(modelId);
        this.logger?.debug(`[MessageEngineContext] 模型实例获取成功`);

        
        const isHandleMessage = buildContext.messageHandle && await buildContext.messageHandle.onUserMessage(session.newMessage, buildContext);

        if(isHandleMessage === false) {
            // 调用模型聊天方法
            this.logger?.debug(`[MessageEngineContext] 开始调用模型chat方法`);
            await model.chat(buildContext);
            this.logger?.debug(`[MessageEngineContext] 模型chat方法执行完成`);
        } else {
            // 处理命令消息
            buildContext.messages.push(new CommandMessage(session.newMessage));
        }

        // 保存上下文
        this.logger?.debug(`[MessageEngineContext] 开始保存工作流上下文`);
        await this.workflowContextManager?.saveContext(buildContext);
        this.logger?.debug(`[MessageEngineContext] 工作流上下文保存完成，消息引擎运行结束`);
    }


}

