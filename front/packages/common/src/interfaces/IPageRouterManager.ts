/**
 * 自定义页面配置项
 */
export interface ICustomPageConfig {
    /** 页面唯一标识 */
    name: string;
    /** 页面标题 */
    title?: string;
    /** 静态文件目录路径 */
    dir: string;
    /** URL 访问路径 */
    urlPath: string;
}

/**
 * 页面路由管理器接口
 * 用于运行时动态管理静态页面路由
 */
export interface IPageRouterManager {
    /**
     * 加载页面配置
     * @param configPath 配置文件路径（可选，默认从 rootDir/www/index.json 加载）
     */
    loadPages(configPath?: string): Promise<void>;

    /**
     * 获取所有已加载的页面配置
     */
    getPages(): Record<string, ICustomPageConfig>;

    /**
     * 根据页面 ID 获取页面配置
     * @param pageId 页面 ID
     */
    getPage(pageId: string): Promise<ICustomPageConfig | undefined>;

    /**
     * 添加或更新页面（自动持久化到文件）
     * @param pageId 页面 ID
     * @param config 页面配置
     */
    setPage(pageId: string, config: ICustomPageConfig): Promise<ICustomPageConfig>;

    /**
     * 移除页面（自动持久化到文件）
     * @param pageId 页面 ID
     */
    removePage(pageId: string): Promise<void>;

    /**
     * 重新加载所有页面配置
     */
    reloadPages(): Promise<void>;
}
