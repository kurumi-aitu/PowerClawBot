import { ITools, IToolsLibrary, IParamInfo, ToolCallContext } from "@xyxandwxx/common";

/**
 * 通用工具实现类
 * 用于包装简单的函数式工具，避免重复定义相同的工具类结构
 */
export class SimpleTool implements ITools {
    /**
     * 工具名称
     */
    public name: string;

    /**
     * 工具描述
     */
    public describe: string;

    /**
     * 工具参数
     */
    public params: IParamInfo[];

    /**
     * 所属工具库
     */
    public toolLibrary: IToolsLibrary;

    /**
     * 工具执行函数
     */
    private handler: (context: ToolCallContext, args: Record<string, any>) => Promise<any>;

    constructor(
        name: string,
        describe: string,
        params: IParamInfo[],
        toolLibrary: IToolsLibrary,
        handler: (context: ToolCallContext, args: Record<string, any>) => Promise<any>
    ) {
        this.name = name;
        this.describe = describe;
        this.params = params;
        this.toolLibrary = toolLibrary;
        this.handler = handler;
    }

    async execute(context: ToolCallContext, args: Record<string, any>): Promise<any> {
        return this.handler(context, args);
    }
}
