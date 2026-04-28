import { IParamInfo, ToolCallContext } from "@/datastructs/index.js";
import { InputScheme } from "./InputScheme.js";
import { IToolsLibrary } from "./IToolsLibrary.js";
import { IAgentBuildMessageContext, IWorkflowPromptContext } from "./IWorkflowPromptContext.js";

/**
 * 工具接口
 */
export interface ITools {

    /**
     * 工具是否启用 (如果 undefined 则默认启用)
     */
    isEnabled? : boolean;

    /**
     * 工具名称
     */
    name : string;

    /**
     * 工具描述
     */
    describe : string;
    
    /**
     * 工具参数
     */
    params: InputScheme | IParamInfo[];

    /**
     * 工具库
     */
    toolLibrary : IToolsLibrary;

    /**
     * 工具执行方法
     * @param context 工具调用上下文
     * @param args 工具参数
     */
    execute(context : ToolCallContext, args : Record<string, any>): Promise<any>;
}




