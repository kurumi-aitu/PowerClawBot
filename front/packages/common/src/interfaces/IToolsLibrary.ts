import { ITools } from "./ITools.js";

/**
 * 工具库类型
 */
export enum ToolsLibraryType{
    /**
     * 系统工具库
     */
    system = "system",

    /**
     * MCP工具库
     */
    mcp = "mcp",
}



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
     * 工具库类型
     */
    toolsLibraryType : ToolsLibraryType;
}


