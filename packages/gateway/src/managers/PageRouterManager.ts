import fs from 'fs';
import path from 'path';
import { autoWired } from '@xyxandwxx/autofac';
import {
    IPageRouterManager,
    ICustomPageConfig,
    ILogger,
    IPowerClawConfig,
    loggerId,
    powerClawConfigId
} from '@xyxandwxx/common';

/**
 * 页面路由管理器实现
 * 运行时动态管理静态页面路由
 */
export class PageRouterManager implements IPageRouterManager {
    /**
     * 已加载的页面配置映射
     */
    private pages: Map<string, ICustomPageConfig> = new Map();

    /**
     * 配置文件路径
     */
    private configFilePath: string | undefined;

    /**
     * 日志记录器
     */
    @autoWired(loggerId)
    private logger: ILogger | undefined;

    /**
     * 配置
     */
    @autoWired(powerClawConfigId)
    private config: IPowerClawConfig | undefined;

    /**
     * 获取配置文件默认路径
     */
    private getDefaultConfigPath(): string {
        return path.join(this.config!.rootDir, 'www', 'index.json');
    }

    /**
     * 持久化页面配置到文件
     */
    private savePages(): void {
        const targetPath = this.configFilePath || this.getDefaultConfigPath();

        try {
            // 确保目录存在
            const dir = path.dirname(targetPath);
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }

            // 将 Map 转为对象
            const pagesToSave: Record<string, { name: string; dir: string; urlPath: string; title?: string }> = {};
            for (const [pageId, pageConfig] of this.pages.entries()) {
                pagesToSave[pageId] = {
                    name: pageConfig.name,
                    dir: pageConfig.dir,
                    urlPath: pageConfig.urlPath,
                    title: pageConfig.title
                };
            }

            fs.writeFileSync(targetPath, JSON.stringify(pagesToSave, null, 4), 'utf-8');
            this.logger?.info(`[PageRouterManager] Pages saved to: ${targetPath}`);
        } catch (err) {
            this.logger?.error('[PageRouterManager] Failed to save pages:', err);
        }
    }

    /**
     * 从配置文件加载页面
     */
    async loadPages(configPath?: string): Promise<void> {
        const targetPath = configPath || this.getDefaultConfigPath();
        this.configFilePath = targetPath;

        try {
            if (!fs.existsSync(targetPath)) {
                this.logger?.warn(`[PageRouterManager] Config file not found: ${targetPath}`);
                return;
            }

            const content = fs.readFileSync(targetPath, 'utf-8');
            const rawPages = JSON.parse(content) as Record<string, { dir: string; name: string; urlPath: string; title?: string }>;

            this.pages.clear();

            for (const [pageId, pageConfig] of Object.entries(rawPages)) {
                if (pageConfig.urlPath && pageConfig.dir) {
                    this.pages.set(pageId, {
                        name: pageConfig.name || pageId,
                        title: pageConfig.title,
                        dir: pageConfig.dir,
                        urlPath: pageConfig.urlPath
                    });
                }
            }

            this.logger?.info(`[PageRouterManager] Loaded ${this.pages.size} pages from: ${targetPath}`);
        } catch (err) {
            this.logger?.error('[PageRouterManager] Failed to load pages:', err);
        }
    }

    /**
     * 获取所有已加载的页面配置
     */
    getPages(): Record<string, ICustomPageConfig> {
        const result: Record<string, ICustomPageConfig> = {};
        for (const [id, config] of this.pages.entries()) {
            result[id] = config;
        }
        return result;
    }

    /**
     * 根据页面 ID 获取页面配置
     */
    async getPage(pageId: string): Promise<ICustomPageConfig | undefined> {
        return this.pages.get(pageId);
    }

    /**
     * 添加或更新页面（自动持久化到文件）
     */
    async setPage(pageId: string, config: ICustomPageConfig): Promise<ICustomPageConfig> {
        // 自动生成 urlPath：/pages/{pageId}
        const pageConfig: ICustomPageConfig = {
            ...config,
            urlPath: `/pages/${pageId}`
        };
        this.pages.set(pageId, pageConfig);
        this.savePages();
        this.logger?.info(`[PageRouterManager] Page '${pageId}' set: ${pageConfig.urlPath} -> ${pageConfig.dir}`);
        return pageConfig;
    }

    /**
     * 移除页面（自动持久化到文件）
     */
    async removePage(pageId: string): Promise<void> {
        const removed = this.pages.delete(pageId);
        if (removed) {
            this.savePages();
            this.logger?.info(`[PageRouterManager] Page '${pageId}' removed`);
        }
    }

    /**
     * 重新加载所有页面配置
     */
    async reloadPages(): Promise<void> {
        this.logger?.info('[PageRouterManager] Reloading pages...');
        await this.loadPages(this.configFilePath);
    }
}
