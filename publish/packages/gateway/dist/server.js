import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { standaloneService } from '@xyxandwxx/autofac';
import { loggerId, powerClawConfigId, pageRouterManagerId } from '@xyxandwxx/common';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
export class GatewayServer {
    app;
    httpServer;
    wss;
    logger;
    config;
    pageRouterManager;
    constructor() {
        this.logger = standaloneService.get(loggerId);
        this.config = standaloneService.get(powerClawConfigId);
        this.pageRouterManager = standaloneService.get(pageRouterManagerId);
        this.app = express();
        this.httpServer = createServer(this.app);
        this.wss = new WebSocketServer({
            server: this.httpServer,
            path: '/ws'
        });
        this.setupMiddlewares();
        this.setupCustomPages();
        this.setupStaticFiles();
    }
    /**
     * 设置中间件
     */
    setupMiddlewares() {
        // CORS 跨域支持
        this.app.use(cors({
            origin: '*',
            credentials: true
        }));
        // JSON 解析
        this.app.use(express.json({ limit: '10mb' }));
        this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));
        // 请求日志
        this.app.use((req, res, next) => {
            this.logger?.debug(`[Gateway] ${req.method} ${req.path}`);
            next();
        });
    }
    /**
     * 设置自定义页面路由（方案 A：统一前缀 + 动态查找）
     */
    setupCustomPages() {
        // 统一前缀 /pages/:pageId，运行时动态查找对应目录
        this.app.use('/pages/:pageId', async (req, res, next) => {
            const pageId = req.params.pageId;
            this.logger?.debug(`[Gateway][CustomPage] ====== Request Start ======`);
            this.logger?.debug(`[Gateway][CustomPage] Request: ${req.method} ${req.originalUrl}`);
            this.logger?.debug(`[Gateway][CustomPage] pageId param: ${pageId}`);
            this.logger?.debug(`[Gateway][CustomPage] req.url (after mount strip): ${req.url}`);
            const pageConfig = await this.pageRouterManager.getPage(pageId);
            if (!pageConfig) {
                this.logger?.warn(`[Gateway][CustomPage] Page NOT found in manager: ${pageId}`);
                this.logger?.debug(`[Gateway][CustomPage] Available pages: ${JSON.stringify(Object.keys(this.pageRouterManager.getPages()))}`);
                this.logger?.debug(`[Gateway][CustomPage] ====== Request End (page not found) ======`);
                return next();
            }
            this.logger?.debug(`[Gateway][CustomPage] Found page config: pageId=${pageId}, dir=${pageConfig.dir}, urlPath=${pageConfig.urlPath}`);
            // 检查目录是否存在
            if (!fs.existsSync(pageConfig.dir)) {
                this.logger?.error(`[Gateway][CustomPage] Page directory does NOT exist: ${pageConfig.dir}`);
                this.logger?.debug(`[Gateway][CustomPage] ====== Request End (dir not exist) ======`);
                return next();
            }
            this.logger?.debug(`[Gateway][CustomPage] Page directory exists: ${pageConfig.dir}`);
            // Bug 修复：Express 的 app.use('/pages/:pageId') 会去掉 /pages 前缀
            // 导致 req.url = /{pageId}/xxx.html
            // express.static 会去找 {dir}/{pageId}/xxx.html，这是错的
            // 需要再去掉 /{pageId} 前缀
            const originalUrl = req.url;
            req.url = req.url.replace(`/${pageId}`, '') || '/';
            this.logger?.debug(`[Gateway][CustomPage] Rewrote req.url: ${originalUrl} -> ${req.url}`);
            this.logger?.debug(`[Gateway][CustomPage] Trying express.static for: ${path.join(pageConfig.dir, req.url)}`);
            // 使用 express.static 提供该目录的服务
            express.static(pageConfig.dir)(req, res, (err) => {
                req.url = originalUrl; // 恢复原始 URL
                if (err) {
                    this.logger?.error(`[Gateway][CustomPage] express.static error:`, err);
                    return next(err);
                }
                this.logger?.debug(`[Gateway][CustomPage] express.static did not find file, passing to SPA fallback`);
                next();
            });
        });
        // SPA fallback：如果静态文件没找到，返回 index.html
        this.app.use('/pages/:pageId', async (req, res, next) => {
            const pageId = req.params.pageId;
            const pageConfig = await this.pageRouterManager.getPage(pageId);
            if (!pageConfig?.dir) {
                return next();
            }
            const indexPath = path.join(pageConfig.dir, 'index.html');
            this.logger?.debug(`[Gateway][CustomPage] SPA fallback check: ${indexPath}`);
            if (fs.existsSync(indexPath)) {
                this.logger?.info(`[Gateway][CustomPage] Serving SPA fallback: ${indexPath} for ${req.originalUrl}`);
                return res.sendFile(indexPath);
            }
            this.logger?.warn(`[Gateway][CustomPage] index.html NOT found at: ${indexPath}`);
            next();
        });
        this.logger?.info('[Gateway] Custom pages router registered at /pages/:pageId');
    }
    /**
     * 设置静态文件服务
     */
    setupStaticFiles() {
        // 获取当前文件的目录路径
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);
        // 默认静态文件目录
        const publicPath = path.resolve(__dirname, '../../web-ui/dist');
        this.app.use(express.static(publicPath));
        this.logger?.info(`[Gateway] Default static files serving from: ${publicPath}`);
    }
    /**
     * 初始化页面路由
     */
    async initPages() {
        await this.pageRouterManager.loadPages();
        // 打印加载的页面信息
        const pages = this.pageRouterManager.getPages();
        const pageIds = Object.keys(pages);
        this.logger?.info(`[Gateway] Loaded ${pageIds.length} custom pages: [${pageIds.join(', ')}]`);
        for (const [pageId, config] of Object.entries(pages)) {
            const dirExists = fs.existsSync(config.dir);
            this.logger?.info(`[Gateway]   - ${pageId}: dir=${config.dir}, exists=${dirExists}, urlPath=${config.urlPath}`);
            if (dirExists) {
                const indexExists = fs.existsSync(path.join(config.dir, 'index.html'));
                this.logger?.info(`[Gateway]     index.html exists: ${indexExists}`);
            }
        }
    }
    /**
     * 注册路由
     */
    registerRoutes(router) {
        this.app.use('/api', router);
    }
    /**
     * 获取 WebSocket 服务器
     */
    getWebSocketServer() {
        return this.wss;
    }
    /**
     * 获取 Express 应用
     */
    getApp() {
        return this.app;
    }
    /**
     * 启动服务器
     */
    async start() {
        return new Promise((resolve) => {
            this.httpServer.listen(this.config.port, this.config.host, () => {
                this.logger?.info(`[Gateway] HTTP Server started on http://${this.config.host}:${this.config.port}`);
                this.logger?.info(`[Gateway] WebSocket Server started on ws://${this.config.host}:${this.config.port}/ws`);
                resolve();
            });
        });
    }
    /**
     * 停止服务器
     */
    async stop() {
        return new Promise((resolve, reject) => {
            // 关闭 WebSocket 服务器
            this.wss.close((err) => {
                if (err) {
                    this.logger?.error('[Gateway] Error closing WebSocket server:', err);
                }
            });
            // 关闭 HTTP 服务器
            this.httpServer.close((err) => {
                if (err) {
                    this.logger?.error('[Gateway] Error closing HTTP server:', err);
                    reject(err);
                }
                else {
                    this.logger?.info('[Gateway] Server stopped');
                    resolve();
                }
            });
        });
    }
}
