import { ITools } from "./ITools";

/**
 * 工具库接口
 */
export interface IToolsLibrary {
    /**
     * 工具库名称
     */
    name : string;

    /**
     * 工具库描述
     */
    describe : string;

    /**
     * 工具库工具列表
     */
    tools : ITools[];

    /**
     * 调用工具
     * @param toolName 工具名称
     * @param args 工具参数
     */
    call(toolName : string, args : Map<string, any>): Promise<any>;
}

