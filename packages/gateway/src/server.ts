import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import { createServer, Server as HTTPServer } from 'http';
import { WebSocketServer } from 'ws';
import { standaloneService } from '@xyxandwxx/autofac';
import { ILogger, loggerId } from '@xyxandwxx/common';

export class GatewayServer {
    private app: Express;
    private httpServer: HTTPServer;
    private wss: WebSocketServer;
    private port: number;
    private logger: ILogger | undefined;

    constructor(port: number = 3000) {
        this.port = port;
        this.app = express();
        this.httpServer = createServer(this.app);
        this.wss = new WebSocketServer({
            server: this.httpServer,
            path: '/ws'
        });
        this.logger = standaloneService.get<ILogger>(loggerId);

        this.setupMiddlewares();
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
            this.httpServer.listen(this.port, '0.0.0.0', () => {
                this.logger?.info(`[Gateway] HTTP Server started on http://0.0.0.0:${this.port}`);
                this.logger?.info(`[Gateway] WebSocket Server started on ws://0.0.0.0:${this.port}/ws`);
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
