import 'reflect-metadata';
import { AssistantMessage, CommandMessage, ILogger, IMessageChannel, IMessageEngineContext, IModel, IWorkflowPromptContext, IWorkflowPromptContextManager, loggerId, MessageSession, modelId, PowerClawConfig, powerClawConfigId, workflowPromptContextId, workflowPromptContextManagerId } from "@xyxandwxx/common";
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



    /**
     * 调用函数 执行工具调用
     * @param context 上下文
     * @param result 助手消息
     * @returns
     */
    protected async callFunctions(context : IWorkflowPromptContext, result: AssistantMessage) : Promise<boolean> {
        if(result.toolCalls && result.toolCalls.length > 0) {
            this.logger?.debug(`[ModelAI] 开始执行工具调用，工具数量: ${result.toolCalls.length}`);
            for (let i = 0; i < result.toolCalls.length; i++) {
                const toolCall = result.toolCalls[i];
                this.logger?.debug(`[ModelAI] 执行工具 ${i + 1}/${result.toolCalls.length}: ${toolCall.name}`);
                try {
                    // 解析工具参数
                    this.logger?.debug(`[ModelAI] 解析工具参数: ${toolCall.arguments}`);
                    const args = JSON.parse(toolCall.arguments);
                    const argsMap = new Map<string, any>();
                    for (const [key, value] of Object.entries(args)) {
                        argsMap.set(key, value);
                    }

                    // 调用工具前的Markdown提示
                    if (context.messageChannel) {
                        const toolCallMessage = "\n### 🔧 工具调用\n**工具名称:** " + toolCall.name + "\n**参数:**\n```json\n" + JSON.stringify(args, null, 2) + "\n```\n";
                        await context.messageChannel.message(toolCallMessage);
                    }

                    // 调用工具
                    this.logger?.debug(`[ModelAI] 开始调用工具: ${toolCall.name}`);
                    const toolResult = await context!.callTool(toolCall.name, argsMap);
                    this.logger?.debug(`[ModelAI] 工具调用成功，结果长度: ${toolResult?.length || 0}`);

                    // 工具执行后的Markdown结果
                    if (context.messageChannel) {
                        const toolResultMessage = "\n### 📝 工具执行结果\n<details>\n<summary>点击展开查看结果</summary>\n\n" + toolResult + "\n\n</details>\n";
                        await context.messageChannel.message(toolResultMessage);
                    }

                    // 创建工具结果消息
                    const toolMessage = new ToolResultMessage(toolCall.id, toolResult);
                    context.messages.push(toolMessage);
                } catch (error : any) {
                    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
                    this.logger?.error(`[ModelAI] 工具 ${toolCall.name} 执行失败: ${errorMessage}`);

                    // 工具执行错误的Markdown提示
                    if (context.messageChannel) {
                        const errorMessageText = "\n### ❌ 工具执行错误\n**工具名称:** " + toolCall.name + "\n**错误信息:**\n```\n" + errorMessage + "\n```\n";
                        await context.messageChannel.message(errorMessageText);
                    }

                    // 创建错误消息
                    const toolMessage = new ToolResultMessage(toolCall.id, "Error: " + errorMessage);
                    context.messages.push(toolMessage);
                }
            }
            this.logger?.debug(`[ModelAI] 所有工具调用完成`);
            return true;
        }
        this.logger?.debug(`[ModelAI] 没有工具需要调用`);
        return false;
    }

}

