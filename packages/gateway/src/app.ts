// 首先导入 reflect-metadata，确保在所有装饰器执行之前加载
import 'reflect-metadata';
import { standaloneService } from "@xyxandwxx/autofac";
import '@/start/register.js';
import { agentManagerId, envManagerId, ILogger, knowledgeManagerId, loggerId, skillManagerId, tasksManagerId, textEmbeddingId, toolsManagerId, userManagerId } from '@xyxandwxx/common';
import router from './routes/index.js';
import { GatewayServer } from './server.js';
import { AgentManager, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { EnvManager } from '@xyxandwxx/env';
import { IncomingMessage } from 'http';
import { WebSocketMessageChannel } from './channels/WebSocketMessageChannel.js';
import { WebSocket } from 'ws';
import { KnowledgeManager } from '@xyxandwxx/rag';
import { TextEmbedding } from '@xyxandwxx/embed';
import { UserManager } from './managers/UserManager.js';
import { initDefaultAdmin } from './start/initDefaultAdmin.js';
import { tokenBlacklist } from './services/TokenBlacklist.js';
import { IPowerClawConfig, powerClawConfigId } from '@xyxandwxx/common';
import { CronTaskManager } from '@xyxandwxx/tasks';

export async function startGateway() {
    const logger = standaloneService.get<ILogger>(loggerId);
    try {
        logger?.info('[Gateway] init environment...');
        await (standaloneService.get(envManagerId) as EnvManager).init();
        // 初始化工具、智能体、技能、环境变量、用户
        logger?.info('[Gateway] Loading tools...');
        await (standaloneService.get(toolsManagerId) as ToolsManager).loadToolsToMemory();
        logger?.info('[Gateway] Loading agents...');
        await (standaloneService.get(agentManagerId) as AgentManager).loadAgentsToMemory();
        logger?.info('[Gateway] Loading skills...');
        await (standaloneService.get(skillManagerId) as SkillManager).loadSkillsToMemory();
        logger?.info('[Gateway] init knowledge...');
        await (standaloneService.get(knowledgeManagerId) as KnowledgeManager).init();
        logger?.info('[Gateway] init text embedding...');
        await (standaloneService.get(textEmbeddingId) as TextEmbedding).initialize();
        logger?.info('[Gateway] Loading users...');
        await (standaloneService.get(userManagerId) as UserManager).loadUsersToMemory();
        await initDefaultAdmin();
        logger?.info('[Gateway] Start tasks...');
        await (standaloneService.get(tasksManagerId) as CronTaskManager).initialize();
        logger?.info('[Gateway] All resources loaded successfully');

        // 初始化 token 黑名单持久化
        const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);
        if (config?.rootDir) {
            await tokenBlacklist.initialize(config.rootDir);
            logger?.info('[Gateway] Token blacklist initialized');
        }

        // 创建并启动 Gateway 服务器
        const server = new GatewayServer();

        // 初始化页面路由
        await server.initPages();

        // 注册路由
        server.registerRoutes(router);

        // 设置 WebSocket 连接处理
        const wss = server.getWebSocketServer();
        wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
            // 从 URL 查询参数中获取 token 和 sessionId
            const url = new URL(req.url || '', `http://${req.headers.host}`);
            const token = url.searchParams.get('token') || '';
            const sessionId = url.searchParams.get('sessionId') || undefined;

            // 创建 WebSocket 消息通道
            const channel = new WebSocketMessageChannel(ws, token, sessionId);
            channel.startChannel();
        });

        // 启动服务器
        await server.start();
        logger?.info('[Gateway] Gateway server is ready');

    } catch (error) {
        logger?.error('[Gateway] Failed to start gateway server:', error);
        process.exit(1);
    }
}


