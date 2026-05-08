import { IToolsLibrary, IPageRouterManager, ToolCallContext, ToolsLibraryType } from "@xyxandwxx/common";
import { SimpleTool } from './datastructs/index.js';

/**
 * 静态页面管理工具库
 * 用于运行时管理静态页面路由的部署和卸载
 */
export class StaticPageManagerLibrary implements IToolsLibrary {
    /**
     * 工具库名称
     */
    public name: string = "staticPageManagerLibrary";

    /**
     * 工具库描述
     */
    public describe: string = "提供静态页面路由的动态管理，包括添加、删除、列出和重载静态页面";

    /**
     * 工具库工具列表
     */
    public tools: SimpleTool[];

    constructor(private pageRouterManager: IPageRouterManager) {
        this.tools = this.initializeTools();
    }
    toolsLibraryType: ToolsLibraryType = ToolsLibraryType.system;

    /**
     * 初始化工具列表
     */
    private initializeTools(): SimpleTool[] {
        return [
            // 1. 添加静态页面
            new SimpleTool(
                "addStaticPage",
                "添加或更新一个静态页面路由，页面内容会从指定目录提供",
                [
                    { name: "pageId", type: "string", description: "页面唯一标识（如 xieyx1231231231231）", required: true },
                    { name: "dir", type: "string", description: "静态文件所在的绝对路径目录", required: true },
                    { name: "name", type: "string", description: "页面名称/标题", required: true },
                    { name: "title", type: "string", description: "页面副标题（可选）", required: false }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const pageId = args["pageId"]?.trim();
                    const dir = args["dir"];
                    const name = args["name"]?.trim();
                    const title = args["title"]?.trim();

                    // 必填字段验证
                    if (!pageId) {
                        throw new Error("页面ID(pageId)不能为空");
                    }
                    if (!dir) {
                        throw new Error("目录路径(dir)不能为空");
                    }
                    if (!name) {
                        throw new Error("页面名称(name)不能为空");
                    }

                    // setPage 现在会自动生成 urlPath，并返回完整的 pageConfig
                    const pageConfig = await this.pageRouterManager.setPage(pageId, {
                        name,
                        title,
                        dir,
                        urlPath: '' // 占位符，会被自动覆盖
                    });

                    return {
                        success: true,
                        message: `静态页面 '${pageId}' 已添加/更新，访问地址: ${pageConfig.urlPath}`,
                        page: { pageId, ...pageConfig }
                    };
                }
            ),

            // 2. 移除静态页面
            new SimpleTool(
                "removeStaticPage",
                "移除一个静态页面路由",
                [
                    { name: "pageId", type: "string", description: "要移除的页面唯一标识", required: true }
                ],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const pageId = args["pageId"]?.trim();

                    if (!pageId) {
                        throw new Error("页面ID(pageId)不能为空");
                    }

                    const page = await this.pageRouterManager.getPage(pageId);
                    if (!page) {
                        return {
                            success: false,
                            message: `页面 '${pageId}' 不存在`
                        };
                    }

                    await this.pageRouterManager.removePage(pageId);

                    return {
                        success: true,
                        message: `静态页面 '${pageId}' 已移除`,
                        removedPage: page
                    };
                }
            ),

            // 3. 列出所有静态页面
            new SimpleTool(
                "listStaticPages",
                "列出所有已配置的静态页面",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    const pages = this.pageRouterManager.getPages();
                    const pageList = Object.entries(pages).map(([pageId, config]) => ({
                        pageId,
                        name: config.name,
                        title: config.title,
                        dir: config.dir,
                        urlPath: config.urlPath
                    }));

                    return {
                        success: true,
                        count: pageList.length,
                        pages: pageList,
                        message: `共找到 ${pageList.length} 个静态页面配置`
                    };
                }
            ),

            // 4. 重新加载静态页面配置
            new SimpleTool(
                "reloadStaticPages",
                "重新加载静态页面配置文件（从 index.json 刷新到内存）",
                [],
                this,
                async (context: ToolCallContext, args: Record<string, any>) => {
                    await this.pageRouterManager.reloadPages();
                    const pages = this.pageRouterManager.getPages();
                    const pageIds = Object.keys(pages);

                    return {
                        success: true,
                        count: pageIds.length,
                        pages: pageIds,
                        message: `静态页面配置已重新加载，共 ${pageIds.length} 个页面`
                    };
                }
            )
        ];
    }

    /**
     * 调用工具
     * @param context 工具调用上下文
     * @param args 工具参数
     */
    public async call(context: ToolCallContext, args: Record<string, any>): Promise<any> {
        const tool = this.tools.find(t => t.name === context.toolName!);
        if (!tool) {
            throw new Error(`工具未找到: ${context.toolName!}`);
        }
        return tool.execute(context, args);
    }
}
