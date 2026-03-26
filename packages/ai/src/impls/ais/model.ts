import { IAI } from "@/common/src/interfaces/IAI";
import { IMessageChannel } from "@/common/src/interfaces/IMessageChannel";
import { IMessageHandle } from "@/common/src/interfaces/IMessageHandle";
import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { autoWired } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@/common/src/serverId";
import { IModel } from "@/common/src/interfaces/IModel";
import { loggerId, AssistantMessage, BaseMessage, CallFunction, getStaticModelInfo, ILogger, IWorkflowPromptContext, MessageRole, ModelInfo, ToolResultMessage, UseModelContext, UserMessage } from "@/common/src";
import { OpenAI } from "openai";
import { ChatCompletionMessage, ChatCompletionMessageParam } from "openai/resources.mjs";
import { buildMessages } from "@/handles";

export class ModelAI implements IModel {
    /**
     * 助手消息
     */
    protected assistant: AssistantMessage = new AssistantMessage('');
    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    protected toolsManager: IToolsManager | null = null;
    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    protected logger : ILogger | undefined;

    /**
     * 处理聊天消息
     * @param message 聊天消息内容
     */
    async chat(context: IWorkflowPromptContext): Promise<void> {
        try {
            // 添加消息
            context.messages.push(new UserMessage(context.session.newMessage));

            while (true) {
                const hasToolCalls = await this.onceCommit(context);
                if (!hasToolCalls) {
                    break;
                }
            }

            if (context.messageChannel) {
                await context.messageChannel.done();
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
            context.messageChannel?.error(errorMessage);
            throw error;
        }
    }

    /**
     * 调用函数 执行工具调用
     * @param context 上下文
     * @param result 助手消息
     * @returns 
     */
    protected async callFunctions(context : IWorkflowPromptContext, result: AssistantMessage) : Promise<boolean> {
        if(result.toolCalls && result.toolCalls.length > 0) {
            for (const toolCall of result.toolCalls) {
                try {
                    // 解析工具参数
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
                    const toolResult = await context!.callTool(toolCall.name, argsMap);
                    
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
            return true;
        }
        return false;
    }

    /**
     * 一次提交消息队列
     */
    protected async onceCommit(context : IWorkflowPromptContext) : Promise<boolean> {
        const result = await this.callAPIStream(context);
        context.messages.push(result);
        
        // 处理工具调用
        return await this.callFunctions(context, result);
    }


    /**
     * 调用API流式处理
     * @param context 上下文
     */
    protected async callAPIStream(context: IWorkflowPromptContext): Promise<AssistantMessage> {
        const useModel : UseModelContext = context.useModels!;
        
        const messages : Array<ChatCompletionMessageParam> = buildMessages(context);
        // 遍历所有模型
        for (const modelConfig of useModel.useModels) {
            const modelInfo = getStaticModelInfo(modelConfig.id);
            if (!modelInfo) continue;
            
            // 遍历当前模型的所有API Key
            for (const apiKey of modelConfig.apiKeys) {
                try {
                    // 创建OpenAI客户端
                    const openai = new OpenAI({
                        apiKey: apiKey,
                        baseURL: modelInfo.baseUrl,
                    });
                    
                    // 使用 OpenAI SDK 进行流式调用
                    const stream = await openai.chat.completions.create({
                        model: modelInfo.modelName,
                        messages: messages,
                        stream: true,
                    });

                    const assistant = new AssistantMessage('');

                    for await (const chunk of stream) {
                        const delta = chunk.choices[0]?.delta;
                        if (delta) {
                            if (delta.content) {
                                assistant.content += delta.content;
                                if (context.messageChannel) {
                                    await context.messageChannel.message(delta.content);
                                }
                            }
                            if (delta.tool_calls) {
                                if (!assistant.toolCalls) {
                                    assistant.toolCalls = [];
                                }
                                for (const toolCall of delta.tool_calls) {
                                    if (toolCall.index !== undefined) {
                                        if (!assistant.toolCalls[toolCall.index]) {
                                            assistant.toolCalls[toolCall.index] = {
                                                id: toolCall.id || "",
                                                name: toolCall.function?.name || "",
                                                arguments: ""
                                            };
                                        }
                                        if (toolCall.function?.arguments) {
                                            assistant.toolCalls[toolCall.index].arguments += toolCall.function.arguments;
                                        }
                                    }
                                }
                            }
                        }
                    }

                    return assistant;
                } catch (error) {
                    // 记录错误并继续尝试下一个API Key
                    this.logger?.error(`API Key failed: ${error}`);
                    continue;
                }
            }
            // 当前模型的所有API Key都失败，尝试下一个模型
            this.logger?.error(`All API Keys failed for model: ${modelConfig.id}`);
        }
        
        // 所有模型和API Key都失败
        throw new Error("All models and API Keys failed");
    }

}
