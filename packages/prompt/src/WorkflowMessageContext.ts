import { MessageSession } from "./MessageSession";
import { RuntimeInfo } from '@xyxandwxx/common-runtime';

/**
 * 工作流消息上下文
 */
export interface WorkflowMessageContext {

    /**
     * 消息会话
     */
    messageSession : MessageSession;

    /**
     * 创建时间
     */
    startTime : number;

    /**
     * 结束时间
     */
    endTime : number;

    /**
     * 工作空间目录
     */
    workspaceDir : string;

    /**
     * 运行时信息
     */
    runtimeInfo : RuntimeInfo;

    
}

