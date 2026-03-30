import { ModelInfo } from "@/config/ModelInfo";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext";
import { AssistantMessage } from "@/messages/message";


/**
 * 模型接口
 */
export interface IModel {

    /**
     * 发送一条消息
     * @param context 上下文
     * @returns 模型回复的消息
     */
    chat(context: IAgentBuildMessageContext) : Promise<AssistantMessage>;
}

