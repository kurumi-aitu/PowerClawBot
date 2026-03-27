import { BaseMessage } from "@/messages/message";
import { MessageSession } from "@/messages/MessageSession";
import { IAgent } from "./IAgent";
import { ISkill } from "./ISkill";
import { IToolsLibrary } from "./IToolsLibrary";
import { UseModelContext } from "@/config/UseModelContext";
import { IMessageHandle } from "./IMessageHandle";
import { IMessageChannel } from "./IMessageChannel";
import { ISkillManager } from "./ISkillManager";
import { IToolsManager } from "./IToolsManager";
import { IAgentManager } from "./IAgentManager";
import { ITools } from "./ITools";
/**
 * 工作流提示上下文接口
 */
export interface IWorkflowPromptContext {
    /**
     * 系统提示
     */
    systemPrompt?: string;
    /**
     * 消息列表
     */
    messages: BaseMessage[];
    /**
     * 是否成功
     */
    success?: boolean;

    /**
     * 令牌数
     */
    tokens?: number;
    
    /**
     * 开始时间
     */
    startTime: number;
    /**
     * 结束时间
     */
    endTime: number;
    /**
     * 会话
     */
    session?: MessageSession;
    /**
     * 使用模型上下文
     */
    useModels?: UseModelContext;
    /**
     * 工作空间目录
     */
    workspaceDir?: string;
    /**
     * 消息处理回调列表
     */
    messageHandles: IMessageHandle[];
    /**
     * 消息通道
     */
    messageChannel?: IMessageChannel;

    /**
     * 推送智能体
     */
    pushAgent(agent: IAgent): void;
    /**
     * 弹出智能体
     */
    popAgent(): IAgent;

    /**
     * 查看当前智能体
     */
    peekAgent(): IAgent | undefined;
    /**
     * 推送技能
     */
    pushSkill(skill: ISkill): void;

    /**
     * 查看当前技能
     */
    peekSkill(): ISkill | undefined;

    /**
     * 弹出技能
     */
    popSkill(): ISkill;
    /**
     * 追加消息
     */
    appendMessage(message: BaseMessage): void;


    /**
     * 调用工具
     */
    callTool(toolName: string, args: Map<string, any>): Promise<string>;
    
    /**
     * 获取当前可以使用的智能体列表
     */
    getAgents(): IAgent[];

    /**
     * 获取当前可以使用的技能列表
     */
    getSkills(): ISkill[];

    /**
     * 获取当前可以使用的工具列表
     */
    getTools(): ITools[];
}
