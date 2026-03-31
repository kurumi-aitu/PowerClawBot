// 首先导入 reflect-metadata，确保在所有装饰器执行之前加载
import 'reflect-metadata';

// 然后导入其他依赖
import { standaloneService, SyncDescriptor } from "@xyxandwxx/autofac";
import {
    agentManagerId,
    messageEngineContextId,
    modelId,
    PowerClawConfig,
    powerClawConfigId,
    skillManagerId,
    toolsManagerId,
    workflowPromptContextManagerId,
    loggerId,
    LogLevel,
    envManagerId,
    messageHandleId,
    CliLogger,
    ILogger,
    workflowPromptContextId,
    agentBuildMessageContextId
} from '@xyxandwxx/common';
import { AgentManager, ModelAI, SkillManager, ToolsManager } from '@xyxandwxx/ai';
import { MessageEngineContext } from "@xyxandwxx/execute";
import { AgentBuildMessageContext, WorkflowMessageContext, WorkflowPromptContextManager, MessageHooker } from "@xyxandwxx/prompt";
import { EnvManager } from '@xyxandwxx/env';
import { GatewayServer } from './server';
import router from './routes';
import { WebSocketMessageChannel } from './channels/WebSocketMessageChannel';
import { WebLoggerService } from './services/LoggerService';

// 注册基础 Logger
standaloneService.register(loggerId, new SyncDescriptor(CliLogger, [LogLevel.Debug], true));

// 启动服务，获取基础 logger 并用 WebLoggerService 包装
standaloneService.startService();
const baseLogger = standaloneService.get<ILogger>(loggerId);
if (baseLogger) {
    const webLogger = new WebLoggerService(baseLogger);
    // 重新注册为 WebLoggerService
    standaloneService.register(loggerId, webLogger as any, true);
}

// 注册其他服务
standaloneService.register(agentManagerId, new SyncDescriptor(AgentManager, [], true));
standaloneService.register(skillManagerId, new SyncDescriptor(SkillManager, [], true));
standaloneService.register(toolsManagerId, new SyncDescriptor(ToolsManager, [], true));
standaloneService.register(messageEngineContextId, new SyncDescriptor(MessageEngineContext, [], true));
standaloneService.register(workflowPromptContextManagerId, new SyncDescriptor(WorkflowPromptContextManager, [], true));
standaloneService.register(powerClawConfigId, new SyncDescriptor(PowerClawConfig, [], true));
standaloneService.register(envManagerId, new SyncDescriptor(EnvManager, [], true));
standaloneService.register(messageHandleId, new SyncDescriptor(MessageHooker, [], true));
standaloneService.register(modelId, new SyncDescriptor(ModelAI, [], false));
standaloneService.register(agentBuildMessageContextId, new SyncDescriptor(AgentBuildMessageContext, [], false));
standaloneService.register(workflowPromptContextId, new SyncDescriptor(WorkflowMessageContext, [], false));

(async () => {
    const logger = standaloneService.get<ILogger>(loggerId);

    try {
        // 初始化工具、智能体、技能、环境变量
        logger?.info('[Gateway] Loading tools, agents, skills...');
        await (standaloneService.get(toolsManagerId) as ToolsManager).loadToolsToMemory();
        await (standaloneService.get(agentManagerId) as AgentManager).loadAgentsToMemory();
        await (standaloneService.get(skillManagerId) as SkillManager).loadSkillsToMemory();
        await (standaloneService.get(envManagerId) as EnvManager).init();
        logger?.info('[Gateway] All resources loaded successfully');

        // 创建并启动 Gateway 服务器
        const server = new GatewayServer(3000);

        // 注册路由
        server.registerRoutes(router);

        // 设置 WebSocket 连接处理
        const wss = server.getWebSocketServer();
        wss.on('connection', (ws, req) => {
            const sessionId = `session-${Date.now()}-${Math.random().toString(36).substring(7)}`;
            logger?.info(`[Gateway] WebSocket client connected: ${sessionId}`);

            // 创建 WebSocket 消息通道
            const channel = new WebSocketMessageChannel(ws, sessionId);
            channel.startChannel();
        });

        // 启动服务器
        await server.start();
        logger?.info('[Gateway] Gateway server is ready');

    } catch (error) {
        logger?.error('[Gateway] Failed to start gateway server:', error);
        process.exit(1);
    }
})()



