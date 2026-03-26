import { IAI } from "@/common/src/interfaces/IAI";
import { IMessageChannel } from "@/common/src/interfaces/IMessageChannel";
import { IMessageHandle } from "@/common/src/interfaces/IMessageHandle";
import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { autoWired } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@/common/src/serverId";
import { IModel } from "@/common/src/interfaces/IModel";
import { AssistantMessage, BaseMessage, CallFunction, IWorkflowPromptContext, MessageRole, ModelInfo, ToolResultMessage, UseModelContext, UserMessage } from "@/common/src";



export abstract class ModelAI implements IModel {
    /**
     * 模型配置
     */
    protected modelInfo: ModelInfo;
    /**
     * 使用模型上下文
     */
    protected useModel: UseModelContext;
    /**
     * 助手消息
     */
    protected assistant: AssistantMessage = new AssistantMessage('');
    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    protected toolsManager: IToolsManager;

    /**
     * 构造函数
     * @param config 模型配置
     */
    constructor(modelInfo: ModelInfo, useModel : UseModelContext) {
        this.modelInfo = modelInfo;
        this.useModel = useModel;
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
    protected abstract callAPIStream(context : IWorkflowPromptContext): Promise<AssistantMessage>;

    /**
     * 处理API流式响应
     * @param context 上下文
     * @param response API响应对象
     */
    protected async processStreamResponse(context : IWorkflowPromptContext, response: Response): Promise<AssistantMessage> {
        if (!response.ok) {
            const errorText = await response.text();
            context.messageChannel?.error(`${this.modelInfo.modelName} API error: ${response.status} - ${errorText}`);
            throw new Error(`${this.modelInfo.modelName} API error: ${response.status} - ${errorText}`);
        }

        const reader = response.body?.getReader();
        if (!reader) {
            context.messageChannel?.error("Failed to get response reader.");
            throw new Error("Failed to get response reader.");
        }

        const decoder = new TextDecoder();
        const assistant = new AssistantMessage('');
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            buffer += chunk;
            const lines = buffer.split("\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
                const trimmedLine = line.trim();
                if (!trimmedLine || trimmedLine === "data: [DONE]") {
                    continue;
                }

                if (trimmedLine.startsWith("data: ")) {
                    try {
                        const jsonStr = trimmedLine.slice(6);
                        const data = JSON.parse(jsonStr);
                        const delta = data.choices?.[0]?.delta;
                        
                        if (delta?.content) {
                            assistant.content += delta.content;
                            if (context.messageChannel) {
                                await context.messageChannel.message(delta.content);
                            }
                        }

                        if (delta?.tool_calls) {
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
                    } catch (e) {
                        context.messageChannel?.error(`Failed to parse SSE data: ${e}`);
                    }
                }
            }
        }

        return assistant;
    }

}
