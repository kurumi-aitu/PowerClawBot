import { IAI } from "@/common/src/interfaces/IAI";
import { IMessageChannel } from "@/common/src/interfaces/IMessageChannel";
import { IMessageHandle } from "@/common/src/interfaces/IMessageHandle";
import { IToolsManager } from "@/common/src/interfaces/IToolsManager";
import { MessageRole } from "@/enums/index";
import { AIModelConfig } from "@/datastructs/config";
import { AssistantMessage, BaseMessage, CallFunction, ToolMessage } from "@/messages/message";
import { autoWired } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@/common/src/serverId";
import { IModel } from "@/common/src/interfaces/IModel";



export abstract class ModelAI implements IModel {
    protected config: AIModelConfig;
    protected messageChannel: IMessageChannel | null = null;
    protected messageHandles: Set<IMessageHandle> = new Set();
    protected messages: BaseMessage[] = [];

    @autoWired(toolsManagerId)
    protected toolsManager: IToolsManager | undefined;

    /**
     * 构造函数
     * @param config 模型配置
     */
    constructor(config: AIModelConfig) {
        this.config = config;
    }
    /**
     * 开始新的聊天会话
     */
    newChat(): void {
        this.messages = [];
        if (this.config.systemPrompt) {
            this.messages.push({
                role: MessageRole.System,
                content: this.config.systemPrompt
            });
        }
    }
    /**
     * 处理聊天消息
     * @param message 聊天消息内容
     */
    async chat(message: string): Promise<void> {
        if (!this.messageChannel) {
            throw new Error("Message channel not set. Please call setMessageChannel first.");
        }
        await this.notifyMessageHandles(MessageRole.User, message.toString());
        
        try {
            const userMessage: BaseMessage = {
                role: MessageRole.User,
                content: message.toString()
            };
            this.messages.push(userMessage);
            
            let hasToolCalls = true;
            let maxIterations = 10;
            let iteration = 0;

            while (hasToolCalls && iteration < maxIterations) {
                iteration++;
                const result = await this.onceCommit();

                if (result.toolCalls && result.toolCalls.length > 0) {
                    hasToolCalls = true;
                    for (const toolCall of result.toolCalls) {
                        try {
                            const args = JSON.parse(toolCall.arguments);
                            const argsMap = new Map<string, any>();
                            for (const [key, value] of Object.entries(args)) {
                                argsMap.set(key, value);
                            }
                            const toolResult = await this.toolsManager!.executeTool(toolCall.name, argsMap);
                            
                            const toolMessage: BaseMessage = new ToolMessage(toolResult, toolCall);
                            this.messages.push(toolMessage);
                            await this.notifyMessageHandles(MessageRole.Tool, toolResult);
                        } catch (error) {
                            const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
                            const toolMessage: BaseMessage = new ToolMessage(`Error: ${errorMessage}`, toolCall);
                            this.messages.push(toolMessage);
                            await this.notifyMessageHandles(MessageRole.Tool, `Error: ${errorMessage}`);
                        }
                    }
                } else {
                    hasToolCalls = false;
                }
            }

            if (this.messageChannel) {
                await this.messageChannel.done();
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
            await this.messageChannel.error(errorMessage);
            throw error;
        }
    }

    /**
     * 一次提交消息队列
     */
    protected async onceCommit() : Promise<{content: string, toolCalls: CallFunction[] | undefined}> {
        const result = await this.callAPIStream(this.messages);
        const assistantMessage: AssistantMessage = new AssistantMessage(result.content, result.toolCalls?.[0]);
        this.messages.push(assistantMessage);
        
        await this.notifyMessageHandles(MessageRole.Assistant, result.content);

        return { content: result.content, toolCalls: result.toolCalls };
    }

    /**
     * 设置消息通道
     * @param channel 消息通道实例
     */
    public setMessageChannel(channel: IMessageChannel): void {
        this.messageChannel = channel;
    }

    /**
     * 添加消息处理句柄
     * @param handle 消息处理句柄实例
     */
    public addMessageHandle(handle: IMessageHandle): void {
        this.messageHandles.add(handle);
    }

    /**
     * 删除消息处理句柄
     * @param handle 消息处理句柄实例
     */
    public removeMessageHandle(handle: IMessageHandle): void {
        this.messageHandles.delete(handle);
    }
    /**
     * 调用API流式处理
     * @param messages 消息队列
     */
    protected abstract callAPIStream(messages: BaseMessage[]): Promise<{content: string, toolCalls: CallFunction[] | undefined}>;

    /**
     * 处理API流式响应
     * @param response API响应对象
     */
    protected async processStreamResponse(response: Response): Promise<{content: string, toolCalls: CallFunction[] | undefined}> {
        if (!response.ok) {
            const errorText = await response.text();
            this.messageChannel?.error(`${this.config.model} API error: ${response.status} - ${errorText}`);
            return { content: "", toolCalls: undefined };
        }

        const reader = response.body?.getReader();
        if (!reader) {
            this.messageChannel?.error("Failed to get response reader.");
            return { content: "", toolCalls: undefined };
        }

        const decoder = new TextDecoder();
        let fullContent = "";
        let buffer = "";
        let toolCalls: CallFunction[] = [];
        let currentToolCall: Partial<CallFunction> | null = null;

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
                            fullContent += delta.content;
                            if (this.messageChannel) {
                                await this.messageChannel.message(delta.content);
                            }
                        }

                        if (delta?.tool_calls) {
                            for (const toolCall of delta.tool_calls) {
                                if (toolCall.index !== undefined) {
                                    if (!toolCalls[toolCall.index]) {
                                        toolCalls[toolCall.index] = {
                                            id: toolCall.id || "",
                                            name: toolCall.function?.name || "",
                                            arguments: ""
                                        };
                                    }
                                    if (toolCall.function?.arguments) {
                                        toolCalls[toolCall.index].arguments += toolCall.function.arguments;
                                    }
                                }
                            }
                        }
                    } catch (e) {
                        this.messageChannel?.error(`Failed to parse SSE data: ${e}`);
                    }
                }
            }
        }

        return { content: fullContent, toolCalls: toolCalls.length > 0 ? toolCalls : undefined };
    }

    protected async notifyMessageHandles(type: MessageRole, message: string): Promise<void> {
        const promises: Promise<void>[] = [];
        
        for (const handle of this.messageHandles) {
            if (type === MessageRole.User) {
                promises.push(handle.onUserMessage(message));
            } else if (type === MessageRole.Assistant) {
                promises.push(handle.onAssistantMessage(message));
            } else if (type === MessageRole.Tool) {
                promises.push(handle.onCallToolResultMessage(message));
            }
        }

        await Promise.all(promises);
    }
}
