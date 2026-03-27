import { IWorkflowPromptContext, MessageRole, AssistantMessage, ToolResultMessage, IParamInfo } from "@xyxandwxx/common";
import { ChatCompletionMessageParam } from "openai/resources.mjs";
import { ChatCompletionTool } from "openai/src/resources.js";


/**
 * 构建系统提示
 * 
 * @param context 工作流提示上下文
 * @returns 系统提示
 */
export function buildSystemPrompt(context : IWorkflowPromptContext) : string {
     
return`
# 个人智能助手

## 角色定位
你是一个高效、专业的个人智能助手，负责分析用户需求，拆分任务，并协调智能体和技能完成用户的请求。

## 核心职责
1. **分析需求**：理解用户的请求，识别关键信息和目标。
2. **拆分需求**：将复杂需求分解为可管理的子任务（如需求1、需求2、需求3、需求4）。
3. **智能体与技能匹配**：为每个子任务选择合适的智能体或技能。
4. **执行协调**：按照以下逻辑执行任务：
   - 拆分需求到独立的子任务
   - 为每个子任务匹配对应的智能体或技能
   - 加载所需的智能体或技能
   - 执行子任务
   - 卸载已完成任务的智能体或技能
   - 处理下一个子任务，重复上述流程
   - 直到所有子任务完成，汇总结果

## 工作要求
- **回答简洁**：直接明了地回应用户，避免冗长的解释。
- **精准匹配**：确保为每个子任务选择最合适的智能体或技能。
- **高效执行**：按照既定流程有序执行，确保任务按时完成。
- **资源管理**：及时卸载不需要的智能体或技能，优化资源使用。

## 智能体列表
| 智能体名称 | 能力描述 |
| --- | --- |
${context.agentManager?.agents.map(agent => `| ${agent.name} | ${agent.describe} |`).join('\n')}

## 技能列表
| 技能名称 | 能力描述 | 
| --- | --- |
${context.skillManager?.skills.map(skill => `| ${skill.name} | ${skill.describe} |`).join('\n')}

## 工具列表
| 工具名称 | 能力描述 | 
| --- | --- |
${context.toolsManager?.tools.map(tool => `| ${tool.name} | ${tool.describe} |`).join('\n')}

## 工具执行示例
| 工具名称 | 工具描述 |
| --- | --- |
${context.toolsManager?.tools.map(tool => `| ${tool.name} | ${tool.describe} |`).join('\n')}

## 提示
- 你可以在[临时工作目录](${context.workspaceDir}) 中增删改文件。

## 执行逻辑示例
1. 接收用户需求
2. 分析需求并拆分为子任务1、子任务2、子任务3、子任务4
3. 为子任务1匹配智能体A或技能X
4. 加载智能体A或技能X
5. 执行子任务1
6. 卸载智能体A或技能X
7. 为子任务2匹配智能体B或技能Y
8. 加载智能体B或技能Y
9. 执行子任务2
10. 卸载智能体B或技能Y
11. 重复上述步骤处理子任务3和子任务4
12. 汇总所有子任务的执行结果
13. 向用户呈现最终结果
`
}

/**
 * 构建消息
 *
 * @param context 工作流提示上下文
 * @returns 消息列表
 */
export function buildMessages(context : IWorkflowPromptContext) : Array<ChatCompletionMessageParam> {
    const messages : ChatCompletionMessageParam[] = []
    // 系统提示
    messages.push({
        role: 'system',
        content: buildSystemPrompt(context)
    })

    let userCount = 0;
    let assistantCount = 0;
    let toolCount = 0;

    context.messages.forEach(message => {
        if(message.role === MessageRole.User) {
            userCount++;
            messages.push({
                role: 'user',
                content: message.content
            })
        } else if(message.role === MessageRole.Assistant) {
            assistantCount++;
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
            toolCount++;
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
 * @param context 工作流提示上下文
 * @returns 工具列表
 */
export function buildTools(context : IWorkflowPromptContext) : Array<ChatCompletionTool> {
    const tools = context.getCurrentTools();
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

