import { ITools, IToolsLibrary } from "@xyxandwxx/common";


export class FileOperatorToolLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string = "fileOperatorToolLibrary";
    /**
     * 工具库描述
     */
    public describe: string;
    /**
     * 工具库中的工具列表
     */
    public tools: ITools[];
    
    
    async call(toolName: string, args: Map<string, any>): Promise<any> {
        throw new Error("Method not implemented.");
    }

}

