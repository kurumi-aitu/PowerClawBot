import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { ILogger, loggerId } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);

// 日志缓存（最多1000行）
const logBuffer: string[] = [];
const MAX_LOG_BUFFER_SIZE = 1000;

// 存储 StreamableHttp 客户端连接
const streamClients: Set<Response> = new Set();

// 添加日志到缓冲区
export function addLogToBuffer(log: string): void {
    logBuffer.push(log);
    if (logBuffer.length > MAX_LOG_BUFFER_SIZE) {
        logBuffer.shift(); // 移除最旧的日志
    }

    // 推送给所有 Stream 客户端
    streamClients.forEach(client => {
        try {
            client.write(`${log}\n`);
        } catch (error) {
            // 客户端已断开，移除它
            streamClients.delete(client);
        }
    });
}

logger.registerCallback(addLogToBuffer);

/**
 * HTTP Streaming 日志推送
 */
router.get('/stream', (req: Request, res: Response) => {
    // 设置 HTTP Streaming 响应头
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Accel-Buffering', 'no'); // 禁用 nginx 缓冲

    // 发送历史日志
    logBuffer.forEach(log => {
        res.write(`${log}\n`);
    });

    // 添加客户端到集合
    streamClients.add(res);

    logger?.debug(`[LogsRoute] Stream client connected, total clients: ${streamClients.size}`);

    // 处理客户端断开
    req.on('close', () => {
        streamClients.delete(res);
        logger?.debug(`[LogsRoute] Stream client disconnected, remaining clients: ${streamClients.size}`);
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
