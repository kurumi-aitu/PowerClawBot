import { IToolsManager } from "@xyxandwxx/common";
import { autoWired } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@xyxandwxx/common";
import { IModel } from "@xyxandwxx/common";
import { loggerId, AssistantMessage, BaseMessage, CallFunction, getStaticModelInfo, ILogger, IWorkflowPromptContext, MessageRole, ModelInfo, ToolResultMessage, UseModelContext, UserMessage } from "@xyxandwxx/common";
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
        this.logger?.debug(`[ModelAI] 开始处理聊天消息，sessionId: ${context.session?.sessionId}`);
        try {
            // 添加消息
            this.logger?.debug(`[ModelAI] 添加用户消息: ${context.session!.newMessage}`);
            context.messages.push(new UserMessage(context.session!.newMessage));

            let loopCount = 0;
            while (true) {
                loopCount++;
                this.logger?.debug(`[ModelAI] 开始第 ${loopCount} 次对话循环`);
                const hasToolCalls = await this.onceCommit(context);
                if (!hasToolCalls) {
                    this.logger?.debug(`[ModelAI] 没有工具调用，退出对话循环`);
                    break;
                }
                this.logger?.debug(`[ModelAI] 存在工具调用，继续下一轮对话`);
            }

            this.logger?.debug(`[ModelAI] 聊天处理完成，共执行 ${loopCount} 轮对话`);
            if (context.messageChannel) {
                await context.messageChannel.done();
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
            this.logger?.debug(`[ModelAI] 聊天处理出错: ${errorMessage}`);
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

    /**
     * 一次提交消息队列
     */
    protected async onceCommit(context : IWorkflowPromptContext) : Promise<boolean> {
        this.logger?.debug(`[ModelAI] 开始执行一次提交`);
        const result = await this.callAPIStream(context);
        context.messages.push(result);
        this.logger?.debug(`[ModelAI] API调用完成，助手响应长度: ${result.content?.length || 0}`);

        // 处理工具调用
        this.logger?.debug(`[ModelAI] 检查是否有工具调用，工具数量: ${result.toolCalls?.length || 0}`);
        const res = await this.callFunctions(context, result);
        context.messageChannel?.onceDone();
        return res;
    }


    /**
     * 调用API流式处理
     * @param context 上下文
     */
    protected async callAPIStream(context: IWorkflowPromptContext): Promise<AssistantMessage> {
        this.logger?.debug(`[ModelAI] 开始调用API流式处理`);
        const useModel : UseModelContext = context.useModels!;

        this.logger?.debug(`[ModelAI] 构建消息列表`);
        const messages : Array<ChatCompletionMessageParam> = buildMessages(context);
        this.logger?.debug(`[ModelAI] 消息列表构建完成，消息数量: ${messages.length}`);

        // 遍历所有模型
        for (const modelConfig of useModel.useModels) {
            const modelInfo = getStaticModelInfo(modelConfig.id);
            if (!modelInfo) {
                this.logger?.warn(`[ModelAI] 未找到模型信息: ${modelConfig.id}`);
                continue;
            }

            this.logger?.debug(`[ModelAI] 尝试使用模型: ${modelConfig.id}, API Key数量: ${modelConfig.apiKeys.length}`);

            // 遍历当前模型的所有API Key
            for (let i = 0; i < modelConfig.apiKeys.length; i++) {
                const apiKey = modelConfig.apiKeys[i];
                this.logger?.debug(`[ModelAI] 尝试第 ${i + 1} 个API Key`);
                try {
                    // 创建OpenAI客户端
                    this.logger?.debug(`[ModelAI] 创建OpenAI客户端，baseURL: ${modelInfo.baseUrl}, model: ${modelInfo.modelName}`);
                    const openai = new OpenAI({
                        apiKey: apiKey,
                        baseURL: modelInfo.baseUrl,
                    });

                    // 使用 OpenAI SDK 进行流式调用
                    this.logger?.debug(`[ModelAI] 开始调用API...`);
                    const stream = await openai.chat.completions.create({
                        model: modelInfo.modelName,
                        messages: messages,
                        stream: true,
                    });

                    this.logger?.debug(`[ModelAI] API调用成功，开始接收流式响应`);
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

                    this.logger?.debug(`[ModelAI] 流式响应接收完成`);
                    return assistant;
                } catch (error) {
                    // 记录错误并继续尝试下一个API Key
                    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
                    this.logger?.error(`[ModelAI] API Key ${i + 1} 失败: ${errorMessage}`);
                    continue;
                }
            }
            // 当前模型的所有API Key都失败，尝试下一个模型
            this.logger?.error(`[ModelAI] 模型 ${modelConfig.id} 的所有API Key都失败`);
        }

        // 所有模型和API Key都失败
        this.logger?.error(`[ModelAI] 所有模型和API Key都失败`);
        throw new Error("All models and API Keys failed");
    }

}
