import { IParamInfo } from "@/datastructs";
import { InputScheme } from "./InputScheme";
import { IToolsLibrary } from "./IToolsLibrary";
import { IWorkflowPromptContext } from "./IWorkflowPromptContext";

/**
 * 工具接口
 */
export interface ITools {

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
     * @param args 工具参数
     */
    execute(context : IWorkflowPromptContext, args : Map<string, any>): Promise<any>;
}




