import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { ILogger, loggerId } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);

// 存储 SSE 客户端连接
const sseClients: Set<Response> = new Set();

// 日志缓存（最多1000行）
const logBuffer: string[] = [];
const MAX_LOG_BUFFER_SIZE = 1000;

// 添加日志到缓冲区
export function addLogToBuffer(log: string): void {
    logBuffer.push(log);
    if (logBuffer.length > MAX_LOG_BUFFER_SIZE) {
        logBuffer.shift(); // 移除最旧的日志
    }

    // 推送给所有 SSE 客户端
    sseClients.forEach(client => {
        try {
            client.write(`data: ${JSON.stringify({ log, timestamp: new Date().toISOString() })}\n\n`);
        } catch (error) {
            // 客户端已断开，移除它
            sseClients.delete(client);
        }
    });
}

/**
 * SSE 日志推送
 */
router.get('/sse', (req: Request, res: Response) => {
    // 设置 SSE 响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');

    // 发送初始化消息
    res.write(`data: ${JSON.stringify({ message: 'Connected to log stream', timestamp: new Date().toISOString() })}\n\n`);

    // 发送历史日志
    logBuffer.forEach(log => {
        res.write(`data: ${JSON.stringify({ log, timestamp: new Date().toISOString() })}\n\n`);
    });

    // 添加客户端到集合
    sseClients.add(res);

    logger?.debug(`[LogsRoute] SSE client connected, total clients: ${sseClients.size}`);

    // 处理客户端断开
    req.on('close', () => {
        sseClients.delete(res);
        logger?.debug(`[LogsRoute] SSE client disconnected, remaining clients: ${sseClients.size}`);
    });
});

/**
 * 获取日志缓冲区（用于测试）
 */
router.get('/buffer', (req: Request, res: Response) => {
    try {
        res.json({
            success: true,
            data: {
                logs: logBuffer,
                count: logBuffer.length
            }
        });
    } catch (error) {
        logger?.error('[LogsRoute] Error getting log buffer:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get log buffer'
        });
    }
});

export default router;
