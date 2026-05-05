import { ChannelMessageType, IAgentBuildMessageContext } from "@xyxandwxx/common";
import { SessionRuntime } from "../SessionRuntime.js";
import { Runner } from "../Runner.js";


/**
 * 处理用户消息
 * @param userMessage 用户消息
 * @param agentContext 智能体上下文
 * @returns 是否处理成功
 */
export async function handleCommandMessage(sessionRuntime : Runner, userMessage: string, agentContext: IAgentBuildMessageContext) : Promise<boolean> {
    try {
        // 调用消息处理函数
        const isHandleMessage = await sessionRuntime.commandMessageHandle?.onInputCommandMessage(userMessage, agentContext);
        return isHandleMessage || false;
    } catch (error) {
        sessionRuntime.logger.error(`[MessageEngineContext] 处理用户命令消息时出错: ${error}`);
        // 发送错误消息到消息通道
        await sessionRuntime.messageMiddleware?.sendMessageEvent<ChannelMessageType.Error>(sessionRuntime.context.sessionId!, ChannelMessageType.Error, {
            error: `处理用户命令消息时出错: ${JSON.stringify(error)}`,
            agentName: agentContext.agent!.name
        });
        return true;
    }
}
