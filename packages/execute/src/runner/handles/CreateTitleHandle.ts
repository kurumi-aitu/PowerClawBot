import { fakeAgentToAsk, IAgentBuildMessageContext, IPowerClawConfig, MessageSession, truncateText } from "@xyxandwxx/common";
import { SessionRuntime } from "../SessionRuntime.js";
import { Runner } from "../Runner.js";


/**
 * 创建标题
 * @param userMessage 用户消息
 */
async function createTitleByLLM(sessionRuntime: Runner,userMessage : string, agentContext : IAgentBuildMessageContext) : Promise<string> {
    try {
        sessionRuntime.logger.debug(`[SessionRuntime] 开始创建标题，用户消息: ${truncateText(userMessage, 50)}`);
        const title = await fakeAgentToAsk(
`
# 请为以下用户消息创建一个简短的标题，要求能概括消息的主要内容，且不超过10个字:\n\n
## 注意
1. 只需要返回标题文本，不要任何解释说明。除了标题任何多余的字符都不需要.
`,
        userMessage, agentContext
        );
        sessionRuntime.logger.debug(`[SessionRuntime] 标题创建完成: "${title}"`);
        return title;
    } catch (error) {
        sessionRuntime.logger.error(`[SessionRuntime] 创建标题失败:`, error);
        return ''; // 返回空字符串作为后备
    }
}


/**
 *  创建标题处理器
 * @param sessionRuntime 会话运行时
 * @param message 消息会话
 * @returns 标题
 * 消息会话
 */
export async function createTitleHandle(sessionRuntime: Runner, message: MessageSession, agentContext : IAgentBuildMessageContext): Promise<string> {
    const config : IPowerClawConfig = sessionRuntime.config;
    if(config.chatSettings.llmTtitle) {
        return await createTitleByLLM(sessionRuntime, message.newMessage, agentContext);
    }
    return truncateText(message.newMessage, 10); // 简单截断作为后备方案
}

