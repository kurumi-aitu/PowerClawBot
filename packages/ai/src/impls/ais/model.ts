import { agentManagerId, IAgentManager, IKnowledgeManager, IParamInfo, ISkillManager, IToolsManager, IWorkflowPromptContext, knowledgeManagerId, PowerClawConfig, powerClawConfigId, skillManagerId, ToolResultMessage } from "@xyxandwxx/common";
import { autoWired } from "@xyxandwxx/autofac";
import { toolsManagerId } from "@xyxandwxx/common";
import { IModel } from "@xyxandwxx/common";
import { loggerId, AssistantMessage, IAgentBuildMessageContext, getStaticModelInfo, ILogger, MessageRole, UseModelContext } from "@xyxandwxx/common";
import { OpenAI } from "openai";
import { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources.mjs";
import path from "node:path";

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
    private config: PowerClawConfig | undefined;

    /**
     * 知识库管理器
     */
    @autoWired(knowledgeManagerId)
    private knowledgeManager: IKnowledgeManager | null = null;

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

            // 统计 tokens 并累加到 context
            if (result.usage) {
                if (!context.tokensUsage) {
                    context.tokensUsage = {
                        promptTokens: 0,
                        completionTokens: 0,
                        totalTokens: 0
                    };
                }
                context.tokensUsage.promptTokens += result.usage.promptTokens || 0;
                context.tokensUsage.completionTokens += result.usage.completionTokens || 0;
                context.tokensUsage.totalTokens += result.usage.totalTokens || 0;
                this.logger?.debug(`[ModelAI] Tokens 统计 - 提示: ${result.usage.promptTokens}, 完成: ${result.usage.completionTokens}, 总计: ${result.usage.totalTokens}`);
                this.logger?.debug(`[ModelAI] 累计 Tokens - 提示: ${context.tokensUsage.promptTokens}, 完成: ${context.tokensUsage.completionTokens}, 总计: ${context.tokensUsage.totalTokens}`);
            }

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
                    return await this.streamMessage(modelContext, context);
                } catch (error) {
                    console.error(error);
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
        this.logger?.info(`[ModelAI] 模型名称: ${staticModelInfo.modelName} (${modelContext.id})`);
        this.logger?.info(`[ModelAI] 可用工具 (${tools.length}): ${toolNames}`);
        this.logger?.info(`[ModelAI] 可用技能 (${skills?.length || 0}): ${skills?.map(s => s.name).join(', ') || '无'}`);
        this.logger?.info(`[ModelAI] =====================================`);

        // 创建OpenAI客户端
        // this.logger?.debug(`[ModelAI] 创建OpenAI客户端，baseURL: ${staticModelInfo.baseUrl}, model: ${staticModelInfo.modelName}, temperature: ${temperature}`);
        const openai = new OpenAI({
            apiKey: apiKey,
            baseURL: staticModelInfo.baseUrl,
            timeout: 60000, // 设置60秒超时
        });

        // 使用 OpenAI SDK 进行流式调用
        const stream = await openai.chat.completions.create({
            model: staticModelInfo.modelName,
            messages: messages,
            temperature: temperature,
            reasoning_effort: staticModelInfo.reasoning ? 'low' : undefined,
            tools: tools.length > 0 ? tools : undefined,
            stream: true,
            stream_options: { include_usage: true }, // 启用流式响应中的 usage 统计
        });

        this.logger?.debug(`[ModelAI] API调用成功，开始接收流式响应`);
        const assistant = new AssistantMessage('');
        let reasoningStarted = false; // 标记推理内容是否已开始
        let reasoningEnded = false;   // 标记推理内容是否已结束

        for await (const chunk of stream) {
            const delta = chunk.choices[0]?.delta;
            if (delta) {
                // 处理推理内容 (thinking 模式)
                // 使用类型断言访问 reasoning_content 字段（OpenAI SDK 类型定义可能未包含此字段）
                const reasoningContent = (delta as any).reasoning_content;
                if (reasoningContent) {
                    // 首次接收推理内容时，发送折叠区域的开始标签
                    if (!reasoningStarted) {
                        reasoningStarted = true;
                        if (context.messageChannel) {
                            await context.messageChannel.assistantMessage('\n\n<details>\n<summary>💭 推理过程</summary>\n\n', context.agent!);
                        }
                    }
                    assistant.reasonContent += reasoningContent;
                    if (context.messageChannel) {
                        await context.messageChannel.assistantMessage(reasoningContent, context.agent!);
                    }
                } else if (reasoningStarted && !reasoningEnded) {
                    // 如果推理已经开始但本次 chunk 没有推理内容，说明推理结束了
                    reasoningEnded = true;
                    if (context.messageChannel) {
                        await context.messageChannel.assistantMessage('\n</details>\n\n', context.agent!);
                    }
                }

                if (delta.content) {
                    assistant.content += delta.content;
                    if (context.messageChannel) {
                        await context.messageChannel.assistantMessage(delta.content, context.agent!);
                    }
                }
                // 处理拒绝内容（与 reasoning_content 不同）
                if (delta.refusal) {
                    this.logger?.warn(`[ModelAI] 模型拒绝回答: ${delta.refusal}`);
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
    }

    /**
     * 构建系统提示
     *
     * @param context 工作流提示上下文
     * @returns 系统提示
     */
    private async buildSystemPrompt(agentContext : IAgentBuildMessageContext) : Promise<string> {
        const agent = agentContext.agent!;
        const agents = await this.agentManager!.getSubAgents(agent);
        const skills = await this.skillManager!.getSkills(agent);
        const memoryContent = await agentContext.loadMemoryContent();
        const knowledgeIds = agent.knowledgeIds || [];

        let prompt = `
${agent.systemPrompt}
## 记忆内容
${memoryContent || '暂无'}

## 系统信息
| 信息 | 值 |
| --- | --- |
| 主机名 | ${this.config?.systemRuntimeInfo?.host || 'N/A'} |
| 平台 | ${this.config?.systemRuntimeInfo?.platform || 'N/A'} |
| 架构 | ${this.config?.systemRuntimeInfo?.arch || 'N/A'} |
`;

        if (agents && agents.length > 0) {
            prompt += `
## 智能体列表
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
this.logger?.debug(`[ModelAI] 知识库列表: \n${prompt}`);
        }

        prompt += `
## 提示
- 你可以在[专用工作目录](${agentContext.workspaceDir}) 中增删改文件, 所有临时文件都必须在该目录下。
`;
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

        context.messages.forEach(message => {
            if(message.role === MessageRole.User) {
                messages.push({
                    role: 'user',
                    content: message.content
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
        })
    
        // 注意：这里无法直接输出日志，因为是纯函数。日志已在调用方添加
        return messages;
    }
    
    /**
     * 构建工具列表
     *
     * @param context 智能体构建消息上下文
     * @returns 工具列表
     */
    private async buildTools(context : IAgentBuildMessageContext) : Promise<Array<ChatCompletionTool>> {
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
