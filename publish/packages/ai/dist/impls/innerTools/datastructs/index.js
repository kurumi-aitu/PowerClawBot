/**
 * 通用工具实现类
 * 用于包装简单的函数式工具，避免重复定义相同的工具类结构
 */
export class SimpleTool {
    /**
     * 工具名称
     */
    name;
    /**
     * 工具描述
     */
    describe;
    /**
     * 工具参数
     */
    params;
    /**
     * 所属工具库
     */
    toolLibrary;
    /**
     * 工具执行函数
     */
    handler;
    constructor(name, describe, params, toolLibrary, handler) {
        this.name = name;
        this.describe = describe;
        this.params = params;
        this.toolLibrary = toolLibrary;
        this.handler = handler;
    }
    async execute(context, args) {
        return this.handler(context, args);
    }
}
