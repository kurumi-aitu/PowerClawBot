import { IMessageChannel, IMessageEngineContext, IModel, IWorkflowPromptContext, IWorkflowPromptContextManager, MessageSession, modelId, PowerClawConfig, powerClawConfigId, workflowPromptContextId, workflowPromptContextManagerId } from "@xyxandwxx/common";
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
     * 运行消息引擎
     */
    async run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void> {
        // 获取工作流上下文管理器
        const buildContext : IWorkflowPromptContext = await this.workflowContextManager!.createContext(session, messageChannel);
        // 获取模型
        const model : IModel = standaloneService.get(modelId);    
        // 调用模型聊天方法
        await model.chat(buildContext);
        // 保存上下文
        await this.workflowContextManager?.saveContext(buildContext);
    }
}

