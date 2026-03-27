import { IMessageChannel, IMessageEngineContext, IWorkflowPromptContext, MessageSession, PowerClawConfig, powerClawConfigId, workflowPromptContextId } from "@xyxandwxx/common";
import { autoWired, standaloneService } from "@xyxandwxx/autofac";
import path from "node:path";

export class MessageEngineContext implements IMessageEngineContext {
    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config : PowerClawConfig | undefined;

    /**
     * 运行消息引擎
     */
    async run(session : MessageSession, messageChannel : IMessageChannel) : Promise<void> {
        // 获取工作流上下文管理器
        const buildContext : IWorkflowPromptContext = standaloneService.get(workflowPromptContextId);

        // 设置上下文 信息
        buildContext.session = session;
        buildContext.messageChannel = messageChannel;
        buildContext.startTime = Date.now();
        buildContext.endTime = 0;
        buildContext.workspaceDir = path.join(this.config!.rootDir, 'session_workspace', session.messageId);
        buildContext.useModels = this.config?.useModelContext;
        
        
        ;
    }
}

