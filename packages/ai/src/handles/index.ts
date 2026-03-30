import { IWorkflowPromptContext, IAgentBuildMessageContext, MessageRole, AssistantMessage, ToolResultMessage, IParamInfo } from "@xyxandwxx/common";
import { ChatCompletionMessageParam } from "openai/resources.mjs";
import { ChatCompletionTool } from "openai/src/resources.js";


/**
 * 构建系统提示
 * 
 * @param context 工作流提示上下文
 * @returns 系统提示
 */
export function buildSystemPrompt(context : IWorkflowPromptContext, agentContext : IAgentBuildMessageContext) : string {
     
return`
${agentContext.agent!.systemPrompt}

## 智能体列表
| 智能体名称 | 能力描述 |
| --- | --- |
${context.getAgents().map(agent => `| ${agent.name} | ${agent.describe} |`).join('\n')}

## 技能列表
| 技能名称 | 能力描述 | 
| --- | --- |
${context.getSkills().map(skill => `| ${skill.name} | ${skill.describe} |`).join('\n')}

## 工具列表
| 工具名称 | 能力描述 | 
| --- | --- |
${context.getTools().map(tool => `| ${tool.name} | ${tool.describe} |`).join('\n')}

## 提示
- 你可以在[临时工作目录](${agentContext.workspaceDir}) 中增删改文件, 所有临时文件都必须在该目录下。
`
}

/**
 * 构建消息
 *
 * @param context 智能体构建消息上下文
 * @returns 消息列表
 */
export function buildMessages(context : IAgentBuildMessageContext) : Array<ChatCompletionMessageParam> {
    const messages : ChatCompletionMessageParam[] = []

    messages.push({
        role: 'system',
        content: buildSystemPrompt(context.workflowPromptContext!, context)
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
                content: assistantMessage.content
            };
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
export function buildTools(context : IAgentBuildMessageContext) : Array<ChatCompletionTool> {
    const tools = context.agent!.tools;
    return tools.map(tool => ({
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

