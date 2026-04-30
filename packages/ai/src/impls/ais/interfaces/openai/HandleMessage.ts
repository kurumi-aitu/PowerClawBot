import { AssistantMessage, IAgentBuildMessageContext, IAgentManager, IAgentMemorySystem, IKnowledgeManager, ILogger, IParamInfo, IPowerClawConfig, ISkillManager, IToolsManager, MessageRole, ToolResultMessage, UserMessage } from "@xyxandwxx/common";
import { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources.js";
import { OpenAI } from "openai";
import fs from "fs/promises";
import path from "path";


/**
 * 构建系统提示
 *
 * @param context 工作流提示上下文
 * @returns 系统提示
 */
export async function buildSystemPrompt(agentContext : IAgentBuildMessageContext,
    agentManager : IAgentManager,
    skillManager : ISkillManager,
    config : IPowerClawConfig,
    knowledgeManager : IKnowledgeManager,
    agentMemorySystem : IAgentMemorySystem
) : Promise<string> {
    if(agentContext.agent!.isFake) {
        return agentContext.agent?.systemPrompt || '';
    }

    const agent = agentContext.agent!;
    const agents = await agentManager.getSubAgents(agent);
    const skills = await skillManager.getSkills(agent);
    const knowledgeIds = agent.knowledgeIds || [];


    let prompt = `
# 关键信息
- **系统平台**:${config.systemRuntimeInfo?.platform || 'N/A'}
- **默认用户工作目录**:${agentContext.workflowPromptContext!.workspaceDir}
- **用户默认昵称**:${agentContext.workflowPromptContext?.username || ''}
- **当前会话ID**:${agentContext.workflowPromptContext?.session?.sessionId || ''}

# 用户基础信息
${agentMemorySystem.getUserPreference(agentContext.workflowPromptContext?.username || '') || '暂无'}

# 笔记工具
- 根据角色定义随时记录适当的内容到笔记中使用工具 -\`saveNoteBook\`.
- 可以使用工具 \`readNodeBookIndexContent\` 来读取当前智能体临时笔记索引内容.
- 可以使用工具 \`readNoteBook\` 来读取笔记内容.

# 记忆工具
- 遇到关于用户的一些实事性问题必须根据 \`readFactMemory\` 来查询用户长期记忆.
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
        const knowledgeInfos = await knowledgeManager.getKnowledges(knowledgeIds);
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

    return prompt;
}


    
/**
 * 构建工具列表
 *
 * @param context 智能体构建消息上下文
 * @returns 工具列表
 */
export async function buildTools(context : IAgentBuildMessageContext, toolsManager : IToolsManager) : Promise<Array<ChatCompletionTool>> {
    if(context.agent!.isFake) {
        return [];
    }
    const tools = await toolsManager.getTools(context.agent!);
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


/**
 * 构建消息列表
 *
 * @param context 智能体构建消息上下文
 * @returns 消息列表
 */
export async function buildMessages(context : IAgentBuildMessageContext,
    agentManager : IAgentManager,
    skillManager : ISkillManager,
    config : IPowerClawConfig,
    knowledgeManager : IKnowledgeManager,
    logger : ILogger,
    agentMemorySystem? : IAgentMemorySystem
)  : Promise<Array<ChatCompletionMessageParam>> {
    const messages : ChatCompletionMessageParam[] = []

    messages.push({
        role: 'system',
        content: await buildSystemPrompt(context, agentManager, skillManager, config, knowledgeManager
            , agentMemorySystem!
        )
    })

    // 获取图片处理策略配置
    const imageStrategy = config.chatSettings?.imageStrategy || 'latest-only';
    const imageRecentCount = config.chatSettings?.imageRecentCount || 3;

    // 找到所有用户消息的索引
    const userMessageIndices = context.messages
        .map((m, i) => m.role === MessageRole.User ? i : -1)
        .filter(i => i !== -1);
    const lastUserMessageIndex = userMessageIndices[userMessageIndices.length - 1] ?? -1;

    for (let i = 0; i < context.messages.length; i++) {
        const message = context.messages[i];

        if(message.role === MessageRole.User || message.role === MessageRole.Timer || message.role === MessageRole.AskAgent) {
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
                                    logger.debug(`[ModelAI] 包含图片: ${doc.fileName} (${(base64.length / 1024).toFixed(2)} KB)`);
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
                            logger.warn(`[ModelAI] 读取文件失败 ${doc.localPath}: ${errMsg}`);  
                        }
                    }

                    const textParts: string[] = [];
                    if (docRefs.length > 0) {
                        textParts.push(docRefs.join('\n'));
                    }
                    // 如果图片被省略，添加提示
                    if (!shouldIncludeImages && imageCount > 0) {
                        textParts.push(`[历史消息包含 ${imageCount} 张图片，已省略以节省token]`);
                        logger.debug(`[ModelAI] 省略 ${imageCount} 张历史图片 (策略: ${imageStrategy})`);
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
    
    // 如果存在技能并且 最后一条消息是用户消息，才添加技能提示消息
    if(messages.length >= 2 &&
        messages[messages.length - 1].role === MessageRole.User
    ) {
        const insertUserMessage : ChatCompletionMessageParam[] = [];
        // 尝试添加 记忆消息
        const userMessageContent : string = messages[messages.length - 1].content as string;
        const memoryMessage = await agentMemorySystem?.rememory(userMessageContent, context);
        // 追加记忆消息
        if(memoryMessage) {
            insertUserMessage.push({
                role: 'user',
                content: memoryMessage
            });
        }

        // 尝试添加技能消息
        const currentLoadedSkill = context.skill;
        if(currentLoadedSkill) {
            insertUserMessage.push({
                role: 'user',
                content: currentLoadedSkill.prompt
            });
        }

        // 追加消息
        if(insertUserMessage.length > 0) {
            const lastUserMsgIndex = messages.length - 2;
            messages.splice(lastUserMsgIndex, 0, ...insertUserMessage);
        }
    }

    return messages;
}

