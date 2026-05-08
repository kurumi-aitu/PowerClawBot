import { autoWired } from "@xyxandwxx/autofac";
import { agentManagerId, ChannelMessageType, IAgentBuildMessageContext, IAgentManager, IHandleCommandMessage, ILogger, IMessageOrientedMiddleware, ISkillManager, IToolsManager, IWorkflowPromptContext, loggerId, messageMiddlewareId, skillManagerId, toolsManagerId } from "@xyxandwxx/common";


/**
 * 命令消息处理类
 * 实现 IHandleCommandMessage 接口
 */
export class CommandMessageHandle implements IHandleCommandMessage {

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger : ILogger | undefined;

    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    private skillManager : ISkillManager | undefined;

    /**
     * 代理管理器
     */
    @autoWired(agentManagerId)
    private agentManager : IAgentManager | undefined;

    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)   
    private toolsManager : IToolsManager | undefined;

    /**
     * 消息中间件
     */
    @autoWired(messageMiddlewareId)
    private messageMiddleware : IMessageOrientedMiddleware | undefined;

    /**
     * 处理用户消息
     * @param message 用户消息内容
     * @param context 工作流上下文
     */
    async onInputCommandMessage(message: String, context: IAgentBuildMessageContext): Promise<boolean> {
        const trimmedMessage = message.trim();

        // 处理 /skills 命令
        if (trimmedMessage === '/skills') {
            await this.handleSkillsCommand(context);
            // 等待一次回答结束
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.OnceDone, {
                agentName: context.agent!.name,
            });
            return true;
        }

        // 处理 /tools 命令
        if (trimmedMessage === '/tools') {
            await this.handleToolsCommand(context);
            // 等待一次回答结束
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.OnceDone, {
                agentName: context.agent!.name,
            });
            return true;
        }

        // 处理 /agents 命令
        if (trimmedMessage === '/agents') {
            await this.handleAgentsCommand(context);
            // 等待一次回答结束
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.OnceDone, {
                agentName: context.agent!.name,
            });
            return true;
        }

        // 处理 /execute 命令
        if (trimmedMessage.startsWith('/execute ')) {
            await this.handleExecuteCommand(trimmedMessage, context);
            // 等待一次回答结束
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.OnceDone, {
                agentName: context.agent!.name,
            }); 
            return true;
        }

        // 查询 agent 拥有过的，子agent\工具\技能\知识库
        // /check_agent 子agent名称
        if(trimmedMessage.startsWith('/check_agent ')) {
            const args = trimmedMessage.split(' ');
            const agentName = args[1];
            const exArg = args[2] || undefined;
            
            await this.handleCheckAgentCommand(agentName, context);  
            // 等待一次回答结束
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.OnceDone>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.OnceDone, {
                agentName: context.agent!.name,
            });     
            return true;
        }
        return false;
    }

    /**
     * 处理 /check_agent 命令
     * @param agentName 子agent名称
     * @param context 工作流上下文
     */
    private async handleCheckAgentCommand(agentName: string, context: IAgentBuildMessageContext) {
        const agent = await this.agentManager?.getAgent(agentName);
        if (!agent) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `子agent ${agentName} 不存在`,
            });
            return;
        }

        let markdown = `# Agent 信息: ${agent.name}\n\n`;
        markdown += `**描述:** ${agent.describe}\n\n`;

        // 展示子 Agents
        markdown += `## 子 Agents\n\n`;
        if (agent.subAgents && agent.subAgents.length > 0) {
            markdown += `| 子Agent名称 |\n`;
            markdown += `|------------|\n`;
            for (const subAgent of agent.subAgents) {
                markdown += `| ${subAgent} |\n`;
            }
        } else if(agent.allowAllAgents) {
            markdown += `*允许所有子Agent*\n`;
        } else {
            markdown += `*暂无子Agent*\n`;
        }
        markdown += `\n`;

        // 展示 Skills
        markdown += `## 技能 (Skills)\n\n`;
        if (agent.skills && agent.skills.length > 0) {
            markdown += `| 技能名称 |\n`;
            markdown += `|----------|\n`;
            for (const skill of agent.skills) {
                markdown += `| ${skill} |\n`;
            }
        } else if(agent.allowAllSkills) {
            markdown += `*允许所有技能*\n`;
        } else {
            markdown += `*暂无技能*\n`;
        }
        markdown += `\n`;

        // 展示 Tools
        markdown += `## 工具 (Tools)\n\n`;
        if (agent.tools && agent.tools.length > 0) {
            markdown += `| 工具名称 |\n`;
            markdown += `|----------|\n`;
            for (const tool of agent.tools) {
                markdown += `| ${tool} |\n`;
            }
        } else if(agent.allowAllTools) {
            markdown += `*允许所有工具*\n`;
        } else {
            markdown += `*暂无工具*\n`;
        }
        markdown += `\n`;

        // 展示知识库
        if (agent.knowledgeIds && agent.knowledgeIds.length > 0) {
            markdown += `## 知识库 (Knowledge)\n\n`;
            markdown += `| 知识库ID |\n`;
            markdown += `|----------|\n`;
            for (const knowledgeId of agent.knowledgeIds) {
                markdown += `| ${knowledgeId} |\n`;
            }
            markdown += `\n`;
        }

        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
            agentName: context.agent!.name,
            message: markdown,
        });
    }

    /**
     * 处理 /skills 命令
     */
    private async handleSkillsCommand(context: IAgentBuildMessageContext): Promise<void> {
        if (!this.skillManager) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `技能管理器未初始化`,
            });
            return;
        }

        const skills = this.skillManager?.skills || [];

        if (skills.length === 0) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `暂无可用技能`,
            });
            return;
        }

        let markdown = '| 技能名称 | 技能描述 |\n';
        markdown += '|----------|----------|\n';

        for (const skill of skills) {
            const name = skill.name || '未命名';
            let description = skill.describe || '无描述';
            // description 最多显示50个字符如果超出则追加显示...
            if (description.length > 50) {
                description = description.slice(0, 100) + '...';
            }
            markdown += `| ${name} | ${description}\n`;
        }

        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
            agentName: context.agent!.name,
            message: markdown,
        });
    }

    /**
     * 处理 /tools 命令
     */
    private async handleToolsCommand(context: IAgentBuildMessageContext): Promise<void> {
        if (!this.toolsManager) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `工具管理器未初始化`,
            });
            return;
        }

        const tools = this.toolsManager?.tools || [];

        if (tools.length === 0) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `暂无可用工具`,
            }); 
            return;
        }

        let markdown = '| 工具名称 | 工具描述 |\n';
        markdown += '|----------|----------|\n';

        for (const tool of tools) {
            const name = tool.name || '未命名';
            let description = tool.describe || '无描述';
            // description 最多显示100个字符如果超出则追加显示...
            if (description.length > 100) {
                description = description.slice(0, 100) + '...';
            }
            markdown += `| ${name} | ${description} |\n`;
        }

        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
            agentName: context.agent!.name,
            message: markdown,
        });
    }

    /**
     * 处理 /agents 命令
     */
    private async handleAgentsCommand(context: IAgentBuildMessageContext): Promise<void> {
        if (!this.agentManager) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `代理管理器未初始化`,
            });
            return;
        }

        const agents = this.agentManager?.agents || [];

        if (agents.length === 0) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `暂无可用代理`,
            });
            return;
        }

        let markdown = '| 代理名称 | 代理描述 |\n';
        markdown += '|----------|----------|\n';

        for (const agent of agents) {
            const name = agent.name || '未命名';
            let description = agent.describe || '无描述';
            // description 最多显示100个字符如果超出则追加显示...
            if (description.length > 100) {
                description = description.slice(0, 100) + '...';
            }
            markdown += `| ${name} | ${description} |\n`;
        }

        await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
            agentName: context.agent!.name,
            message: markdown,
        });
    }

    /**
     * 处理 /execute 命令
     */
    private async handleExecuteCommand(message: string, context: IAgentBuildMessageContext): Promise<void> {
        // 解析命令: /execute <toolName> <args>
        // 移除 "/execute " 前缀
        const commandContent = message.substring(9).trim();

        // 找到第一个空格，分离 toolName 和 args
        const firstSpaceIndex = commandContent.indexOf(' ');

        let toolName: string;
        let argsString: string;

        if (firstSpaceIndex === -1) {
            // 没有参数的情况
            toolName = commandContent;
            argsString = '{}';
        } else {
            // 有参数的情况，第一个空格之前是 toolName，之后的所有内容都是 args
            toolName = commandContent.substring(0, firstSpaceIndex);
            argsString = commandContent.substring(firstSpaceIndex + 1).trim();
        }

        if (!toolName) {
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: `请指定要执行的工具名称\n用法: /execute <toolName> <args>`,
            });
            return;
        }

        try {
            this.logger?.info(`执行工具: ${toolName}, 参数: ${argsString}`);

            // 将 args 字符串解析为 JSON 对象
            let argsObject = JSON.parse(argsString) as Record<string, any>;
            const argsMap = new Map<string, any>(Object.entries(argsObject));
            this.logger?.info(`执行工具: ${toolName}, 参数 : `, argsMap);
            const result = await context.callTool(toolName, '1111', argsMap);

            let markdown = `## 工具执行结果\n\n`;
            markdown += `**工具名称:** ${toolName}\n\n`;
            markdown += `**执行参数:** ${argsString}\n\n`;
            markdown += `**执行结果:**\n\n\`\`\`\n${JSON.stringify(result, null, 2)}\n\`\`\``;

            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: markdown,
            });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            this.logger?.error(`工具执行失败: ${errorMessage}`);
            await this.messageMiddleware?.sendMessageEvent<ChannelMessageType.AssistantMessage>(context.workflowPromptContext!.session!.sessionId, ChannelMessageType.AssistantMessage, {
                agentName: context.agent!.name,
                message: errorMessage,
            }); 
        }
    }


  
}
