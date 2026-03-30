import { IToolsManager } from "@xyxandwxx/common";
import { autoWired } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@xyxandwxx/common";
import { IModel } from "@xyxandwxx/common";
import { loggerId, AssistantMessage, IAgentBuildMessageContext, getStaticModelInfo, ILogger, MessageRole, UseModelContext } from "@xyxandwxx/common";
import { OpenAI } from "openai";
import { ChatCompletionMessageParam } from "openai/resources.mjs";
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
     * 处理聊天消息 - 执行单次 API 调用
     * @param context 智能体构建消息上下文
     * @returns 助手消息
     */
    async chat(context: IAgentBuildMessageContext): Promise<AssistantMessage> {
        this.logger?.debug(`[ModelAI] 开始单次 API 调用`);
        try {
            const result = await this.callAPIStream(context);
            this.logger?.debug(`[ModelAI] API 调用完成，助手响应长度: ${result.content?.length || 0}, 工具调用数: ${result.toolCalls?.length || 0}`);
            return result;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
            this.logger?.error(`[ModelAI] API 调用出错: ${errorMessage}`);
            throw error;
        }
    }

    /**
     * 优先使用 当前 context 上提供的模型信息，从context.workflowPromptContext?.useModels 中检索出符合要求的模型信息集合返回，如果context没有提供，则使用 context.workflowPromptContext?.useModels
     * @param context 智能体消息上下文
     */
    private getUseModelInfos(context : IAgentBuildMessageContext) : UseModelContext[] {
        if(!context.useModels || context.useModels.length === 0) {
            return context.workflowPromptContext?.useModels || [];
        }

        // 模型信息
        const useModels : UseModelContext[] = []

        for(const info of context.useModels) {
            const item = context.workflowPromptContext?.useModels?.find(m => m.id === info.id);
            if(item) {
                useModels.push(item);
            }
        }
        return useModels;
    }

    /**
     * 调用API流式处理
     * @param context 智能体构建消息上下文
     */
    protected async callAPIStream(context: IAgentBuildMessageContext): Promise<AssistantMessage> {
        this.logger?.debug(`[ModelAI] 开始调用API流式处理`);

        // 获取模型配置上下文
        const modelsToUse: UseModelContext[] = this.getUseModelInfos(context);

        // 遍历所有模型
        for (const modelContext of modelsToUse) {
            this.logger?.debug(`[ModelAI] 尝试使用模型: ${modelContext.id}, 共有 ${modelContext.apiKeys.length} 个API Key`);
            // 遍历当前模型的所有API Key
            for (let i = 0; i < modelContext.apiKeys.length; i++) {
                this.logger?.debug(`[ModelAI] 尝试第 ${i + 1}/${modelContext.apiKeys.length} 个API Key`);
                try {
                    const result = await this.streamMessage(modelContext, context);
                    this.logger?.debug(`[ModelAI] API Key ${i + 1} 调用成功`);
                    return result;
                } catch (error) {
                    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
                    this.logger?.error(`[ModelAI] 模型 ${modelContext.id} 的第 ${i + 1}/${modelContext.apiKeys.length} 个API Key失败: ${errorMessage}`);
                    // 如果还有更多API Key，继续尝试
                    if (i < modelContext.apiKeys.length - 1) {
                        this.logger?.debug(`[ModelAI] 继续尝试下一个API Key...`);
                    }
                    continue;
                }
            }
            // 当前模型的所有API Key都失败，尝试下一个模型
            this.logger?.error(`[ModelAI] 模型 ${modelContext.id} 的所有 ${modelContext.apiKeys.length} 个API Key都失败`);
        }

        // 所有模型和API Key都失败
        const totalModels = modelsToUse.length;
        const totalKeys = modelsToUse.reduce((sum, m) => sum + m.apiKeys.length, 0);
        this.logger?.error(`[ModelAI] 所有模型和API Key都失败 - 共尝试了 ${totalModels} 个模型, ${totalKeys} 个API Key`);
        throw new Error(`所有模型和API Key都失败 - 共尝试了 ${totalModels} 个模型, ${totalKeys} 个API Key`);
    }

    /**
     * 执行单次模型对话的流式处理
     * @param modelContext 模型配置上下文
     * @param context 智能体构建消息上下文
     */
    protected async streamMessage(modelContext: UseModelContext, context: IAgentBuildMessageContext): Promise<AssistantMessage> {
        const staticModelInfo = getStaticModelInfo(modelContext.id);
        if (!staticModelInfo) {
            throw new Error(`未找到模型信息: ${modelContext.id}`);
        }

        // 获取当前使用的 API Key（第一个可用的）
        const apiKey = modelContext.apiKeys?.[0];
        if (!apiKey) {
            throw new Error(`模型 ${modelContext.id} 没有可用的 API Key`);
        }

        // 构建消息
        const messages = buildMessages(context);
        const temperature = modelContext.temperature ?? 0.7;

        // 创建OpenAI客户端
        this.logger?.debug(`[ModelAI] 创建OpenAI客户端，baseURL: ${staticModelInfo.baseUrl}, model: ${staticModelInfo.modelName}, temperature: ${temperature}`);
        const openai = new OpenAI({
            apiKey: apiKey,
            baseURL: staticModelInfo.baseUrl,
            timeout: 60000, // 设置60秒超时
        });

        // 使用 OpenAI SDK 进行流式调用
        this.logger?.debug(`[ModelAI] 开始调用API...`);
        const stream = await openai.chat.completions.create({
            model: staticModelInfo.modelName,
            messages: messages,
            temperature: temperature,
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
                        await context.messageChannel.assistantMessage(delta.content, context.agent!);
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
    }
}
