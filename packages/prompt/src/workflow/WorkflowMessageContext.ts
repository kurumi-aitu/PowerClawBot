import 'reflect-metadata';
import { autoWired } from '@xyxandwxx/autofac';
import { RuntimeInfo, IWorkflowPromptContext, BaseMessage, MessageSession, IAgent, IMessageChannel, IMessageHandle, ISkill, UseModelContext, ITools, IAgentManager, ISkillManager, IToolsManager, skillManagerId, agentManagerId, toolsManagerId } from '@xyxandwxx/common';
import { IToolsLibrary } from '@xyxandwxx/common/dist/interfaces/IToolsLibrary';

/**
 * 工作流消息上下文
 */
export class WorkflowMessageContext implements IWorkflowPromptContext {
    /**
     * 技能管理器
     */
    @autoWired(skillManagerId)
    public skillManager?: ISkillManager | undefined;
    /**
     * 工具管理器
     */
    @autoWired(toolsManagerId)
    public toolsManager?: IToolsManager | undefined;
    /**
     * 代理管理器
     */
    @autoWired(agentManagerId)
    public agentManager?: IAgentManager | undefined;
    getCurrentTools(): ITools[] {
        throw new Error('Method not implemented.');
    }
    
   /**
     * 是否成功
     */
    public success?: boolean = true;
    /**
     * 令牌数
     */
    public tokens?: number; 
    /**
     * 系统提示
     */
    public systemPrompt?: string = '';
    /**
     * 消息列表
     */
    public messages: BaseMessage[] = [];
    /**
     * 开始时间
     */
    public startTime: number = Date.now();
    /**
     * 结束时间
     */
    public endTime: number = Date.now();
    /**
     * 消息会话
     */
    public session?: MessageSession;
    /**
     * 工作空间目录
     */
    public workspaceDir?: string = '';
    /**
     * 运行时信息
     */
    public runtimeInfo?: RuntimeInfo;

    /**
     * 消息会话
     */
    public messageSession?: MessageSession;

    /**
     * 模型上下文
     */
    public useModels?: UseModelContext;
    /**
     * 消息句柄
     */
    public messageHandles: IMessageHandle[] = [];
    /**
     * 消息通道
     */
    public messageChannel?: IMessageChannel;    
    
    /**
     * 代理列表
     */
    public agents: IAgent[] = [];

    /**
     * 技能列表
     */
    public skills: ISkill[] = [];

     /**
     * 工具库列表
     */
    public toolsLibraries: IToolsLibrary[] = [];


    pushAgent(agent: IAgent): void {
        this.agents.push(agent);
    }
    popAgent(): IAgent {
        return this.agents.pop()!;
    }
    pushSkill(skill: ISkill): void {
        this.skills.push(skill);
    }
    popSkill(): ISkill {
        return this.skills.pop()!;
    }
    appendMessage(message: BaseMessage): void {
        this.messages.push(message);
    }
    pushToolsLibrary(toolLibrary: IToolsLibrary): void {
        this.toolsLibraries.push(toolLibrary);
    }
    popToolsLibrary(): IToolsLibrary {
        return this.toolsLibraries.pop()!;
    }

    findToolLibrary(toolName: string): ITools | undefined {
        var toolLibrary = this.toolsLibraries.find(toolLibrary => toolLibrary.tools.find(tool => tool.name === toolName));
        return toolLibrary?.tools[0];
    }

    callTool(toolName: string, args: Map<string, any>): Promise<string> {
        throw new Error('Method not implemented.');
    }
    
}

