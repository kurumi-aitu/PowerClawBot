import { ModelInfo } from "@/config/ModelInfo";
import { IWorkflowPromptContext } from "./IWorkflowPromptContext";
import { AssistantMessage } from "@/messages/message";


/**
 * 模型接口
 */
export interface IModel {
    
    /**
     * 模型信息
     */
    modelInfo : ModelInfo;

    /**
     * 发送一条消息
     * @param context 上下文
     */
    chat(context: IWorkflowPromptContext) : Promise<void>;
}

