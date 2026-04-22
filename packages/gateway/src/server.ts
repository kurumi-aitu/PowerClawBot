import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import { createServer, Server as HTTPServer } from 'http';
import { WebSocketServer } from 'ws';
import { standaloneService } from '@xyxandwxx/autofac';
import { ILogger, loggerId, IPowerClawConfig, powerClawConfigId } from '@xyxandwxx/common';
import path from 'path';
import { fileURLToPath } from 'url';

export class GatewayServer {
    private app: Express;
    private httpServer: HTTPServer;
    private wss: WebSocketServer;
    private logger: ILogger | undefined;
    private config: IPowerClawConfig;

    constructor() {
        this.logger = standaloneService.get<ILogger>(loggerId);
        this.config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

        this.app = express();
        this.httpServer = createServer(this.app);
        this.wss = new WebSocketServer({
            server: this.httpServer,
            path: '/ws'
        });

        this.setupMiddlewares();
        this.setupStaticFiles();
    }

    /**
     * 设置中间件
     */
    private setupMiddlewares(): void {
        // CORS 跨域支持
        this.app.use(cors({
            origin: '*',
            credentials: true
        }));

        // JSON 解析
        this.app.use(express.json({ limit: '10mb' }));
        this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));

        // 请求日志
        this.app.use((req: Request, res: Response, next) => {
            this.logger?.debug(`[Gateway] ${req.method} ${req.path}`);
            next();
        });
    }

    /**
     * 设置静态文件服务
     */
    private setupStaticFiles(): void {
        // 获取当前文件的目录路径
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = path.dirname(__filename);

        // 设置 public 目录为静态文件目录
        const publicPath = path.resolve(__dirname, '../../web-ui/dist');
        this.app.use(express.static(publicPath));

        this.logger?.info(`[Gateway] Static files serving from: ${publicPath}`);
    }

    /**
     * 注册路由
     */
    public registerRoutes(router: express.Router): void {
        this.app.use('/api', router);
    }

    /**
     * 获取 WebSocket 服务器
     */
    public getWebSocketServer(): WebSocketServer {
        return this.wss;
    }

    /**
     * 获取 Express 应用
     */
    public getApp(): Express {
        return this.app;
    }

    /**
     * 启动服务器
     */
    public async start(): Promise<void> {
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
    public async stop(): Promise<void> {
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
                } else {
                    this.logger?.info('[Gateway] Server stopped');
                    resolve();
                }
            });
        });
    }
}
