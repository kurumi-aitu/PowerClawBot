import { AssistantMessage, CallFunction, ChannelMessageType, IAgentBuildMessageContext, IWorkflowStack, ToolResultMessage, truncateValue } from "@xyxandwxx/common";
import { Runner } from "../Runner.js";


/**
 * 调用工具函数
 * @param agentContext 智能体上下文
 * @param assistant 智能体回复消息
 * @param toolCall 工具调用
 */
async function callFunction(
    stacks: IWorkflowStack[],
    sessionRuntime : Runner,
    agentContext: IAgentBuildMessageContext,
    toolCall: CallFunction
) {
    try {
        // 解析工具参数
        const args = JSON.parse(toolCall.arguments) as Record<string, any>;

        // 推送"调用前"事件
        await sessionRuntime.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallBefore>(
            sessionRuntime.context.sessionId!,
            ChannelMessageType.ToolCallBefore,
            {
                toolName: toolCall.name,
                agentName: agentContext.agent!.name,
                args: truncateValue(args, sessionRuntime.config!.chatSettings!.toolCallEventMaxChars)
            }
        );

        // 调用工具
        sessionRuntime.logger?.debug(`[MessageEngineContext] 开始调用工具: ${toolCall.name}`);
        const toolResult = await agentContext.callTool(stacks, toolCall.name, toolCall.id, args);
        agentContext.toolUsage?.addSuccess(toolCall.name);
        sessionRuntime.logger?.debug(`[MessageEngineContext] 工具调用成功，结果: `, toolResult.substring(0, Math.min(toolResult.length, 100)));

        // 推送"成功"事件
        await sessionRuntime.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallSuccess>(
            sessionRuntime.context.sessionId!,
            ChannelMessageType.ToolCallSuccess,
            {
                toolName: toolCall.name,
                agentName: agentContext.agent!.name,
                result: truncateValue(toolResult, sessionRuntime.config!.chatSettings!.toolCallEventMaxChars),
            }
        );

        // 创建工具结果消息
        const toolMessage = new ToolResultMessage(toolCall.id, toolResult, true);
        agentContext.appendMessage(toolMessage);
    } catch (error : any) {
        agentContext.toolUsage?.addFail(toolCall.name);
        const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
        sessionRuntime.logger?.error(`[MessageEngineContext] 工具 ${toolCall.name} 执行失败: ${errorMessage}`);

        // 推送"失败"事件
        await sessionRuntime.messageMiddleware?.sendMessageEvent<ChannelMessageType.ToolCallFailed>(
            sessionRuntime.context.sessionId!,
            ChannelMessageType.ToolCallFailed,
            {
                toolName: toolCall.name,
                agentName: agentContext.agent!.name,
                error: truncateValue(errorMessage, sessionRuntime.config!.chatSettings!.toolCallEventMaxChars),
            }
        );

        // 创建错误消息
        const toolMessage = new ToolResultMessage(toolCall.id, "Error: " + errorMessage, false);
        agentContext.appendMessage(toolMessage);

        // 收集错误信息
        agentContext.appendErrorMessage(`工具 ${toolCall.name} 执行失败: ${errorMessage}`);
    }
}



/**
 * 调用函数 执行工具调用
 * @param agentContext 智能体上下文
 * @param assistant 助手消息
 * @returns 是否有工具调用
 */
export async function callFunctions(
    stacks: IWorkflowStack[],
    sessionRuntime : Runner,
    agentContext: IAgentBuildMessageContext,
    assistant: AssistantMessage
): Promise<boolean> {
    if(assistant.toolCalls && assistant.toolCalls.length > 0) {
        sessionRuntime.logger?.debug(`[MessageEngineContext] 开始执行工具调用，工具数量: ${assistant.toolCalls.length}`);
        // 并行调用工具函数
        for (const toolCall of assistant.toolCalls) {
            await callFunction(stacks, sessionRuntime, agentContext, toolCall);
        }
        return true;
    }
    return false;
}


