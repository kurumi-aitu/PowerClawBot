
import { ITools, IToolsLibrary, IWorkflowPromptContext } from "@xyxandwxx/common";

export class AgentAndSkillsManagerLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string;
    /**
     * 工具库描述
     */
    public describe: string;
    /**
     * 工具库工具列表
     */
    public tools: ITools[] = [];

    constructor() {
        this.name = "AgentAndSkillsManagerLibrary";
        this.describe = "代理和技能管理工具库";

    }


    public async call(context: IWorkflowPromptContext, toolName: string, args: Map<string, any>): Promise<any> {
        
    }

}

