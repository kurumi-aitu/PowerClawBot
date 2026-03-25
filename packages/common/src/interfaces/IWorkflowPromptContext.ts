import { BaseMessage } from "@/messages/message";
import { MessageSession } from "@/messages/MessageSession";
import { IAgent } from "./IAgent";
import { ISkill } from "./ISkill";
import { IToolsLibrary } from "./IToolsLibrary";
import { UseModelContext } from "@/config/UseModelContext";
import { IMessageHandle } from "./IMessageHandle";
import { IMessageChannel } from "./IMessageChannel";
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
     * 推送技能
     */
    pushSkill(skill: ISkill): void;
    /**
     * 弹出技能
     */
    popSkill(): ISkill;
    /**
     * 追加消息
     */
    appendMessage(message: BaseMessage): void;
    /**
     * 推送工具库
     */
    pushToolsLibrary(toolLibrary: IToolsLibrary): void;
    /**
     * 弹出工具库
     */
    popToolsLibrary(): IToolsLibrary;
}
