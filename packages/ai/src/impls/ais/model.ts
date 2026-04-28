import { agentManagerId, ChannelMessageDataType, ChannelMessageType, IAgentManager, IKnowledgeManager, IMessageOrientedMiddleware, IParamInfo, ISkillManager, IToolsManager, IWorkflowPromptContext, knowledgeManagerId, messageMiddlewareId, IPowerClawConfig, powerClawConfigId, skillManagerId, ToolResultMessage } from "@xyxandwxx/common";
import { autoWired, paramInject } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@xyxandwxx/common";
import { IModel } from "@xyxandwxx/common";
import { loggerId, AssistantMessage, IAgentBuildMessageContext, getStaticModelInfo, ILogger, MessageRole, UseModelContext, UserMessage } from "@xyxandwxx/common";
import { OpenAI } from "openai";
import fs from "fs/promises";
import path from "path";
import { ChatCompletionMessageParam, ChatCompletionTool, ChatCompletionChunk } from "openai/resources.mjs";
import { ModelErrorHandler, ErrorHandleStatus, ErrorHandleState } from "./ModelErrorHandler.js";
import { AbortError } from "./AbortError.js";

/**
 * 推理状态
 */
interface ReasoningState {
    /**
     * 推理是否已开始
     */
    started: boolean;
    /**
     * 推理是否已结束
     */
    ended: boolean;
}

// 错误信息收集器
interface ErrorInfo {
    modelId: string;
    keyIndex: number;
    error: string;
}

export class ModelAI implements IModel {
    /**
     * 助手消息
     */
    protected assistant: AssistantMessage = new AssistantMessage('');

    /**
     * 模型错误处理器
     */
    protected errorHandler: ModelErrorHandler;

    /**
     * 终止标志
     */
    private aborted: boolean = false;

    /**
     * 当前的 OpenAI 流式响应控制器
     */
    private currentAbortController: AbortController | null = null;

    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    protected toolsManager: IToolsManager | null = null;

    /**
     * 代理管理器
     */
    @autoWired(agentManagerId)
    protected agentManager: IAgentManager | null = null;

    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    protected skillManager: ISkillManager | null = null;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    protected logger : ILogger | undefined;

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config: IPowerClawConfig | undefined;

    /**
     * 知识库管理器
     */
    @autoWired(knowledgeManagerId)
    private knowledgeManager: IKnowledgeManager | null = null;
    /**
     * 消息中间件
     */
    private messageMiddleware: IMessageOrientedMiddleware | undefined;

    constructor(
        @paramInject(messageMiddlewareId) messageMiddleware: IMessageOrientedMiddleware) {
        // errorHandler 会在 logger 和 messageMiddleware 注入后初始化
        this.errorHandler = new ModelErrorHandler();
        this.messageMiddleware = messageMiddleware;
    }

    /**
     * 确保 errorHandler 有 logger 和 messageMiddleware
     */
    private ensureErrorHandler(): void {
        if ((this.logger || this.messageMiddleware) &&
            (!this.errorHandler['logger'] || !this.errorHandler['messageMiddleware'])) {
            this.errorHandler = new ModelErrorHandler(this.logger, this.messageMiddleware!);
        }
    }

    /**
     * 终止当前正在进行的流式回复
     */
    abort(): void {
        this.logger?.warn(`[ModelAI] 收到终止请求，正在中断流式回复`);
        this.aborted = true;

        // 如果有正在进行的请求，中断它
        if (this.currentAbortController) {
            this.currentAbortController.abort();
            this.currentAbortController = null;
        }
    }

    /**
     * 处理聊天消息 - 执行单次 API 调用
     * @param context 智能体构建消息上下文
     * @returns 助手消息
     */
    async chat(context: IAgentBuildMessageContext): Promise<AssistantMessage> {
        if(context.agent!.isFake) {
            this.messageMiddleware = undefined; // 临时智能体不使用消息中间件
        }
        // 重置终止标志
        this.aborted = false;
        this.currentAbortController = null;
        this.ensureErrorHandler();
        const result = await this.callAPIStream(context);
        this.logger?.debug(`[ModelAI] API 调用完成，助手响应长度: ${result.content?.length || 0}, 工具调用数: ${result.toolCalls?.length || 0}`);

        // 统计 tokens 并累加到 context
        if (result.usage) {
            context.appendTokensUsage(result.usage);
            // 记录使用的模型ID
            if(result.useModelId) {
                context.workflowPromptContext?.appendModelUsage(result.useModelId, result.usage);
                this.config?.appendModelTokenUsage(result.useModelId, result.usage);
            }
            this.logger?.debug(`[ModelAI] Tokens 统计 - 提示: ${result.usage?.promptTokens || 0}, 完成: ${result.usage?.completionTokens || 0}, 总计: ${result.usage?.totalTokens || 0}`);
            this.logger?.debug(`[ModelAI] 累计 Tokens - 提示: ${context.tokensUsage?.promptTokens || 0}, 完成: ${context.tokensUsage?.completionTokens || 0}, 总计: ${context.tokensUsage?.totalTokens || 0}`);
        }
        return result;
    }

    /**
     * 优先使用 当前 context 上提供的模型信息，从context.workflowPromptContext?.useModels 中检索出符合要求的模型信息集合返回，如果context没有提供，则使用 context.workflowPromptContext?.useModels
     * @param context 智能体消息上下文
     */
    private getUseModelInfos(context : IAgentBuildMessageContext) : UseModelContext[] {
        if(!context.agent?.models || context.agent.models.length === 0) {
            return this.config?.useModelContext || [];
        }

        // 模型信息
        const useModels : UseModelContext[] = []

        for(const info of context.agent!.models) {
            const item = this.config?.useModelContext?.find(m => m.id === info);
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

        // 错误信息收集器
        const errors: ErrorInfo[] = [];
        // 异常处理状态
        const errorHandleState : ErrorHandleState = {
            toolCallMismatchRetried: false,
        }

        // 遍历所有模型
        for (const modelContext of modelsToUse) {
            // this.logger?.debug(`[ModelAI] 尝试使用模型: ${modelContext.id}, 共有 ${modelContext.apiKeys.length} 个API Key`);
            // 遍历当前模型的所有API Key
            for (let i = 0; i < modelContext.apiKeys.length; i++) {
                // 检查是否已被终止
                if (this.aborted) {
                    throw new AbortError("请求已被终止");
                }

                try{
                    const result = await this.streamMessage(modelContext, context);
                    result.useModelId = modelContext.id;
                    return result;
                } catch (error) {
                    const errorMessage = error instanceof Error ? error.message : JSON.stringify(error);
                    // 收集错误信息
                    const errorInfo: ErrorInfo = {
                        modelId: modelContext.id,
                        keyIndex: i,
                        error: errorMessage
                    };
                    errors.push(errorInfo);

                    this.logger?.error(
                        `[ModelAI] 模型 ${modelContext.id} 的第 ${i + 1}/${modelContext.apiKeys.length} 个API Key失败: ${errorMessage}`
                    );

                    // 使用错误处理器处理错误
                    const handleResult = await this.errorHandler.handleError(
                        error instanceof Error ? error : new Error(errorMessage),
                        context.messages,
                        errorHandleState,
                        context
                    );

                    // 根据处理结果决定是否递归重试
                    if (handleResult.status === ErrorHandleStatus.Retry) {
                        i--;
                        continue;
                    }
                    // 如果错误处理器返回 Abort 状态，立即停止所有尝试
                    if (handleResult.status === ErrorHandleStatus.Abort) {
                        this.logger?.warn(`[ModelAI] 错误处理器返回 Abort 状态，停止所有尝试`);
                        throw error;
                    }
                }
            }
            // 当前模型的所有API Key都失败，尝试下一个模型
            this.logger?.error(`[ModelAI] 模型 ${modelContext.id} 的所有 ${modelContext.apiKeys.length} 个API Key都失败`);
        }

        // 所有模型和API Key都失败
        const errorDetails = this.errorHandler.formatErrors(errors, modelsToUse);
        throw new Error(errorDetails);
    }

    /**
     * 处理流式响应的 delta 数据
     * @param delta chunk 的 delta 数据
     * @param assistant 助手消息对象
     * @param reasoningState 推理状态
     * @param context 智能体构建消息上下文
     */
    private async processDelta(
        delta: ChatCompletionChunk.Choice.Delta,
        assistant: AssistantMessage,
        reasoningState: ReasoningState,
        context: IAgentBuildMessageContext
    ): Promise<void> {
        // 处理推理内容 (thinking 模式)
        // 使用类型断言访问 reasoning_content 字段（OpenAI SDK 类型定义可能未包含此字段）
        const reasoningContent = (delta as any).reasoning_content;
        if (reasoningContent) {
            // 首次接收推理内容时，发送折叠区域的开始标签
            if (!reasoningState.started) {
                reasoningState.started = true;
                await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(
                    context.workflowPromptContext!.session!.sessionId,
                    ChannelMessageType.AssistantMessage,
                    {
                        message: '\n\n<details>\n<summary>💭 推理过程</summary>\n\n',
                        agentName: context.agent!.name
                    }
                );
            }
            assistant.reasonContent += reasoningContent;
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(
                context.workflowPromptContext!.session!.sessionId,
                ChannelMessageType.AssistantMessage,
                {
                    message: reasoningContent,
                    agentName: context.agent!.name
                }
            );
        } else if (reasoningState.started && !reasoningState.ended) {
            // 如果推理已经开始但本次 chunk 没有推理内容，说明推理结束了
            reasoningState.ended = true;
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(
                context.workflowPromptContext!.session!.sessionId,
                ChannelMessageType.AssistantMessage,
                {
                    message: '\n</details>\n\n',
                    agentName: context.agent!.name
                }
            );
        }

        // 处理普通内容
        if (delta.content) {
            assistant.content += delta.content;
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(
                context.workflowPromptContext!.session!.sessionId,
                ChannelMessageType.AssistantMessage,
                {
                    message: delta.content,
                    agentName: context.agent!.name
                }
            );
        }

        // 处理拒绝内容（与 reasoning_content 不同）
        if (delta.refusal) {
            this.logger?.warn(`[ModelAI] 模型拒绝回答: ${delta.refusal}`);
        }

        // 处理工具调用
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
        const messages = await this.buildMessages(context);
        // this.logger?.debug(`[ModelAI, ${context.agent?.name}] : ${JSON.stringify(messages, null, 2)}`);
        // 构建工具列表
        const tools = await this.buildTools(context);

        // 获取技能列表
        const skills = await this.skillManager!.getSkills(context.agent!);

        const temperature = modelContext.temperature ?? 1;

        // 记录模型执行信息
        const toolNames = tools.filter(t => t.type === 'function').map(t => t.function.name).join(', ') || '无';
        this.logger?.info(`[ModelAI] ========== 模型执行信息 ==========`);
        this.logger?.info(`[ModelAI] Agent名称: ${context.agent?.name || 'N/A'}`);
        this.logger?.info(`[ModelAI] 是否是临时智能体: ${context.agent?.isFake}`);
        this.logger?.info(`[ModelAI] 模型名称: ${staticModelInfo.modelName} (${modelContext.id})`);
        this.logger?.info(`[ModelAI] 可用工具 (${tools.length}): ${toolNames}`);
        this.logger?.info(`[ModelAI] 可用技能 (${skills?.length || 0}): ${skills?.map(s => s.name).join(', ') || '无'}`);
        this.logger?.info(`[ModelAI] =====================================`);

        // 检查是否已被终止
        if (this.aborted) {
            throw new AbortError();
        }

        // 创建 AbortController
        this.currentAbortController = new AbortController();

        // 创建OpenAI客户端
        // this.logger?.debug(`[ModelAI] 创建OpenAI客户端，baseURL: ${staticModelInfo.baseUrl}, model: ${staticModelInfo.modelName}, temperature: ${temperature}`);
        const openai = new OpenAI({
            apiKey: apiKey,
            baseURL: staticModelInfo.baseUrl,
            timeout: 60000, // 设置60秒超时
        });

        try {
            // this.logger?.debug(`[ModelAI] 开始流式调用[${context.agent?.name} : \n\n]`, JSON.stringify(messages, null, 2), '\n\n');
            // 使用 OpenAI SDK 进行流式调用
            const stream = await openai.chat.completions.create({
                model: staticModelInfo.modelName,
                messages: messages,
                temperature: temperature,
                reasoning_effort: staticModelInfo.reasoning && this.config?.chatSettings?.showThinking ? 'low' : undefined,
                tools: tools.length > 0 ? tools : undefined,
                stream: true,
                stream_options: { include_usage: true }, // 启用流式响应中的 usage 统计
            }, {
                signal: this.currentAbortController.signal
            });

            this.logger?.debug(`[ModelAI] API调用成功，开始接收流式响应`);
            const assistant = new AssistantMessage('');
            const reasoningState: ReasoningState = { started: false, ended: false };

            for await (const chunk of stream) {
                // 检查是否已被终止
                if (this.aborted) {
                    this.logger?.warn(`[ModelAI] 检测到终止标志，中断流式响应`);
                    throw new AbortError();
                }

                const delta = chunk.choices[0]?.delta;
                if (delta) {
                    await this.processDelta(delta, assistant, reasoningState, context);
                }
                // 获取 usage 信息（在流式响应的最后一个 chunk 中）
                if (chunk.usage) {
                    assistant.usage = {
                        promptTokens: chunk.usage.prompt_tokens || 0,
                        completionTokens: chunk.usage.completion_tokens || 0,
                        totalTokens: chunk.usage.total_tokens || 0
                    };
                }
            }

            this.logger?.debug(`[ModelAI] 流式响应接收完成`);
            return assistant;
        } catch (error) {
            // 检查是否是 AbortController 抛出的错误
            if (error instanceof Error && 
                (
                    error.name.toLocaleLowerCase() === 'aborterror' || 
                    error.message.toLocaleLowerCase() === 'request was aborted'
                )
            ) {
                this.logger?.warn(`[ModelAI] 请求被终止: ${error.message}`);
                throw new AbortError();
            }
            // 重新抛出其他错误
            throw error;
        } finally {
            // 清理 AbortController
            this.currentAbortController = null;
        }
    }

    /**
     * 构建系统提示
     *
     * @param context 工作流提示上下文
     * @returns 系统提示
     */
    private async buildSystemPrompt(agentContext : IAgentBuildMessageContext) : Promise<string> {
        if(agentContext.agent!.isFake) {
            return agentContext.agent?.systemPrompt || '';
        }


        const agent = agentContext.agent!;
        const agents = await this.agentManager!.getSubAgents(agent);
        const skills = await this.skillManager!.getSkills(agent);
        const memoryContent = await agentContext.loadMemoryIndexContext();
        const knowledgeIds = agent.knowledgeIds || [];


const now = new Date();
const year = now.getFullYear();
const month = now.getMonth() + 1;
const date = now.getDate();
const hour = now.getHours();
const minute = now.getMinutes();
const second = now.getSeconds();

        let prompt = `
# 关键信息
- **系统平台**: ${this.config?.systemRuntimeInfo?.platform || 'N/A'}
- **当前时间**: ${year}-${month}-${date} ${hour}:${minute}:${second}
- [用户工作目录](${agentContext.workflowPromptContext!.workspaceDir}),存放多\`智能体\`共享内容,如有单独指定其他目录,则优先使用其他.
- 用户默认昵称 : ${agentContext.workflowPromptContext?.username || ''}
- 当前会话ID : ${agentContext.workflowPromptContext?.session?.sessionId || ''}
## 记忆索引
${memoryContent || '暂无'}
`;

        if (agents && agents.length > 0) {
            prompt += `
## 可派遣的子智能体列表
| 智能体名称 | 能力描述 |
| --- | --- |
${agents.map(agent => `| ${agent?.name || ''} | ${agent?.describe || ''} |`).join('\n')}
`;
        }

        if (skills && skills.length > 0) {
            prompt += `
## 技能列表
| 技能名称 | 能力描述 |
| --- | --- |
${skills.map(skill => `| ${skill?.name || ''} | ${skill?.describe || ''} |`).join('\n')}
`;
        }

        if(knowledgeIds && knowledgeIds.length > 0) {
            const knowledgeInfos = await this.knowledgeManager!.getKnowledges(knowledgeIds);
            prompt += `
## 知识库列表
| 知识库ID | 知识库名称 | 知识库标签 |
| --- | --- | --- |
${knowledgeInfos.map(info => `| ${info.id || ''} | ${info.name || ''} | ${info.tags?.join(', ') || ''} |`).join('\n')}
`;
        }

        prompt += `

${agent.systemPrompt}
`;

        const currentLoadedSkill = agentContext.skill;
        if(currentLoadedSkill) {
            prompt += `
## 当前技能
${currentLoadedSkill.prompt}
`;
        }
        return prompt;
    }
    
    /**
     * 构建消息列表
     *
     * @param context 智能体构建消息上下文
     * @returns 消息列表
     */
    private async buildMessages(context : IAgentBuildMessageContext)  : Promise<Array<ChatCompletionMessageParam>> {
        const messages : ChatCompletionMessageParam[] = []

        messages.push({
            role: 'system',
            content: await this.buildSystemPrompt(context)
        })

        // 获取图片处理策略配置
        const imageStrategy = this.config?.chatSettings?.imageStrategy || 'latest-only';
        const imageRecentCount = this.config?.chatSettings?.imageRecentCount || 3;

        // 找到所有用户消息的索引
        const userMessageIndices = context.messages
            .map((m, i) => m.role === MessageRole.User ? i : -1)
            .filter(i => i !== -1);
        const lastUserMessageIndex = userMessageIndices[userMessageIndices.length - 1] ?? -1;

        for (let i = 0; i < context.messages.length; i++) {
            const message = context.messages[i];

            if(message.role === MessageRole.User || message.role === MessageRole.AskAgent) {
                let content: string | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = message.content;

                if (message.role === MessageRole.User) {
                    const userMsg = message as UserMessage;

                    // 判断是否应该包含图片
                    let shouldIncludeImages = false;
                    if (imageStrategy === 'all') {
                        shouldIncludeImages = true;
                    } else if (imageStrategy === 'latest-only') {
                        shouldIncludeImages = i === lastUserMessageIndex;
                    } else if (imageStrategy === 'recent-n') {
                        // 找到当前消息在用户消息列表中的位置
                        const userMsgPosition = userMessageIndices.indexOf(i);
                        const isInRecentN = userMsgPosition >= userMessageIndices.length - imageRecentCount;
                        shouldIncludeImages = isInRecentN;
                    }

                    if (userMsg.documents && userMsg.documents.length > 0) {
                        const imageParts: Array<{ type: 'image_url'; image_url: { url: string } }> = [];
                        const docRefs: string[] = [];
                        let imageCount = 0;

                        for (const doc of userMsg.documents) {
                            try {
                                const docPath = doc.localPath;
                                const ext = path.extname(docPath).toLowerCase();
                                const mimeMap: Record<string, string> = {
                                    '.png': 'image/png',
                                    '.jpg': 'image/jpeg',
                                    '.jpeg': 'image/jpeg',
                                    '.gif': 'image/gif',
                                    '.webp': 'image/webp',
                                    '.svg': 'image/svg+xml',
                                };
                                const mimeType = mimeMap[ext];

                                if (mimeType) {
                                    if (shouldIncludeImages) {
                                        // 包含完整图片
                                        const buffer = await fs.readFile(docPath);
                                        const base64 = buffer.toString('base64');
                                        imageParts.push({
                                            type: 'image_url',
                                            image_url: { url: `data:${mimeType};base64,${base64}` }
                                        });
                                        this.logger?.debug(`[ModelAI] 包含图片: ${doc.fileName} (${(base64.length / 1024).toFixed(2)} KB)`);
                                    } else {
                                        // 历史消息中的图片用文字描述代替，节省 token
                                        imageCount++;
                                    }
                                } else {
                                    // 对于非图片文件，使用 localPath
                                    docRefs.push(`[${doc.fileName}](${doc.localPath})`);
                                }
                            } catch (err) {
                                const errMsg = err instanceof Error ? err.message : String(err);
                                this.logger?.warn(`[ModelAI] 读取文件失败 ${doc.localPath}: ${errMsg}`);
                            }
                        }

                        const textParts: string[] = [];
                        if (docRefs.length > 0) {
                            textParts.push(docRefs.join('\n'));
                        }
                        // 如果图片被省略，添加提示
                        if (!shouldIncludeImages && imageCount > 0) {
                            textParts.push(`[历史消息包含 ${imageCount} 张图片，已省略以节省token]`);
                            this.logger?.debug(`[ModelAI] 省略 ${imageCount} 张历史图片 (策略: ${imageStrategy})`);
                        }
                        if (message.content) {
                            textParts.push(message.content);
                        }

                        const parts: Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> = [];
                        if (textParts.length > 0) {
                            parts.push({ type: 'text', text: textParts.join('\n\n') });
                        }
                        parts.push(...imageParts);

                        if (parts.length > 0) {
                            content = parts;
                        }
                    }
                }

                messages.push({
                    role: 'user',
                    content
                })

            } else if(message.role === MessageRole.Assistant) {
                const assistantMessage = message as AssistantMessage;
                const msg: ChatCompletionMessageParam = {
                    role: 'assistant',
                    content: (!assistantMessage.content || assistantMessage.content === '') ? '' : assistantMessage.content
                };
                // 添加推理内容（thinking 模式）
                // 使用类型断言，因为 OpenAI SDK 类型定义可能未包含 reasoning_content 字段
                if (assistantMessage.reasonContent) {
                    (msg as any).reasoning_content = assistantMessage.reasonContent;
                }
                if(assistantMessage.toolCalls && assistantMessage.toolCalls.length > 0) {
                    msg.tool_calls = assistantMessage.toolCalls.map(tc => ({
                        id: tc.id,
                        type: "function" as const,
                        function: {
                            name: tc.name,
                            arguments: tc.arguments
                        }
                    }));
                }
                messages.push(msg);
            } else if(message.role === MessageRole.ToolResult) {
                const toolMessage = message as ToolResultMessage;
                messages.push({
                    role: 'tool',
                    content: toolMessage.content,
                    tool_call_id: toolMessage.callId
                })
            }
        }

        return messages;
    }
    
    /**
     * 构建工具列表
     *
     * @param context 智能体构建消息上下文
     * @returns 工具列表
     */
    private async buildTools(context : IAgentBuildMessageContext) : Promise<Array<ChatCompletionTool>> {
        if(context.agent!.isFake) {
            return [];
        }
        const tools = await this.toolsManager!.getTools(context.agent!);
        return tools!.map(tool => ({
            type: "function" as const,
            function: {
                name: tool.name,
                description: tool.describe,
                parameters: Array.isArray(tool.params) ? {
                    type: "object",
                    properties: tool.params.reduce((props, param : IParamInfo) => {
                        props[param.name] = {
                            type: param.type,
                            description: param.description
                        };
                        if (param.default !== undefined) {
                            props[param.name].default = param.default;
                        }
                        if (param.enum) {
                            props[param.name].enum = param.enum;
                        }
                        return props;
                    }, {} as Record<string, any>),
                    required: tool.params.filter(param => param.required).map(param => param.name)
                } : tool.params as any
            }
        }));
    }
}
