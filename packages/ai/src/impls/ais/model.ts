import { IAI } from "@/common/src/interfaces/IAI";
import { IMessageChannel } from "@/common/src/interfaces/IMessageChannel";
import { IMessageHandle } from "@/common/src/interfaces/IMessageHandle";
import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { autoWired } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@/common/src/serverId";
import { IModel } from "@/common/src/interfaces/IModel";
import { AssistantMessage, BaseMessage, CallFunction, getStaticModelInfo, IWorkflowPromptContext, MessageRole, ModelInfo, ToolResultMessage, UseModelContext, UserMessage } from "@/common/src";
import { OpenAI } from "openai";

export class ModelAI implements IModel {
    /**
     * 模型配置
     */
    protected modelInfo: ModelInfo | undefined;
    /**
     * 使用的模型的上下文
     */
    protected useModelConfig: UseModelContext | undefined;


    /**
     * 助手消息
     */
    protected assistant: AssistantMessage = new AssistantMessage('');
    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    protected toolsManager: IToolsManager | null = null;
    

    private createOpenAIClient(context : IWorkflowPromptContext) : OpenAI {
        const useModel : UseModelContext = context.useModels!;

        for(const model of useModel.useModels) {
            const info : ModelInfo = getStaticModelInfo(model.id);
            if(info) {
                this.modelInfo = info;
                this.useModelConfig = useModel;
            }
        }

        return new OpenAI({
            apiKey: this.useModelConfig?.useModels[0].apiKeys[0],
            baseURL: this.modelInfo!.baseURL,
        });
    }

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
     * 一次提交消息队列
     */
    protected async onceCommit(context : IWorkflowPromptContext) : Promise<boolean> {
        const result = await this.callAPIStream(context);
        context.messages.push(result);
        
        if(result.toolCalls && result.toolCalls.length > 0) {
            for (const toolCall of result.toolCalls) {
                try {
                    const args = JSON.parse(toolCall.arguments);
                    const argsMap = new Map<string, any>();
                    for (const [key, value] of Object.entries(args)) {
                        argsMap.set(key, value);
                    }
                    const toolResult = await this.toolsManager!.executeTool(toolCall.name, argsMap);
                    
                    const toolMessage = new ToolResultMessage(toolCall.id, toolResult);
                    context.messages.push(toolMessage);
                    if (context.messageChannel) {
                        await context.messageChannel.message(`Tool result: ${toolResult}`);
                    }
                } catch (error) {
                    const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
                    const toolMessage = new ToolResultMessage(toolCall.id, `Error: ${errorMessage}`);
                    context.messages.push(toolMessage);
                    if (context.messageChannel) {
                        await context.messageChannel.message(`Tool error: ${errorMessage}`);
                    }
                }
            }
            return true;
        }
        return false;
    }

    /**
     * 调用API流式处理
     * @param context 上下文
     */
    protected async callAPIStream(context: IWorkflowPromptContext): Promise<AssistantMessage> {
        // 转换消息格式
        const messages = context.messages.map(msg => {
            if (msg.role === MessageRole.User) {
                return { role: "user", content: msg.content };
            } else if (msg.role === MessageRole.Assistant) {
                return { 
                    role: "assistant", 
                    content: msg.content,
                    tool_calls: msg.toolCalls?.map(tc => ({
                        id: tc.id,
                        type: "function",
                        function: {
                            name: tc.name,
                            arguments: tc.arguments
                        }
                    }))
                };
            } else if (msg.role === MessageRole.Tool) {
                return {
                    role: "tool",
                    content: msg.content,
                    tool_call_id: msg.toolCallId
                };
            }
            return { role: "system", content: this.config.systemPrompt || "" };
        });

        // 添加系统提示
        if (!messages.some(msg => msg.role === "system")) {
            messages.unshift({ role: "system", content: this.config.systemPrompt || "" });
        }

        // 使用 OpenAI SDK 进行流式调用
        const stream = await this.openai.chat.completions.create({
            model: this.config.model!,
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
    }

    /**
     * 获取模型名称
     */
    protected abstract getModelName(): string;

}
