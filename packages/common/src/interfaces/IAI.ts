import { IWorkflowPromptContext } from '@/interfaces/IWorkflowPromptContext';
import { IMessageChannel } from "./IMessageChannel";
import { IMessageHandle } from "./IMessageHandle";


export interface IAI {

    /**
     * 发送一条消息
     * @param context 上下文
     */
    chat(context: IWorkflowPromptContext) : Promise<void>;


}

