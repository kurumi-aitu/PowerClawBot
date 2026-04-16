import { Router, Request, Response } from 'express';
import { query, validationResult } from 'express-validator';
import { standaloneService } from '@xyxandwxx/autofac';
import { IWorkflowPromptContextManager, workflowPromptContextManagerId, ILogger, loggerId, PowerClawConfig, powerClawConfigId } from '@xyxandwxx/common';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { MessageHistoryService } from '../services/MessageHistoryService.js';

const router = Router();

/**
 * 获取会话历史消息（分页）
 * GET /api/messages/:sessionId
 * 查询参数：
 * - limit: 每页消息数量（默认50）
 * - offset: 跳过的消息数量（默认0）
 * - beforeTimestamp: 获取该时间戳之前的消息（可选，用于滚动加载）
 */
router.get('/:sessionId', authenticateToken, [
    query('limit')
        .optional()
        .isInt({ min: 1, max: 200 })
        .withMessage('Limit must be between 1 and 200'),
    query('offset')
        .optional()
        .isInt({ min: 0 })
        .withMessage('Offset must be a non-negative integer'),
    query('beforeTimestamp')
        .optional()
        .isInt({ min: 0 })
        .withMessage('beforeTimestamp must be a non-negative integer')
], async (req: Request, res: Response) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            res.status(400).json({
                success: false,
                error: 'Invalid parameters',
                details: errors.array()
            });
            return;
        }

        const sessionIdParam = req.params.sessionId;
        const sessionId = Array.isArray(sessionIdParam) ? sessionIdParam[0] : sessionIdParam;

        // 从配置获取默认 limit
        const config = standaloneService.get<PowerClawConfig>(powerClawConfigId);
        const defaultLimit = config?.chatSettings?.defaultMessageLimit || 50;

        const limit = parseInt(req.query.limit as string || String(defaultLimit));
        const offset = parseInt(req.query.offset as string || '0');
        const beforeTimestamp = req.query.beforeTimestamp
            ? parseInt(req.query.beforeTimestamp as string)
            : undefined;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!contextManager) {
            res.status(500).json({
                success: false,
                error: 'Context manager service not available'
            });
            return;
        }

        // 使用共享的历史消息服务
        const result = await MessageHistoryService.getSessionHistory(
            contextManager,
            sessionId,
            limit + offset, // 获取 offset + limit 条消息
            beforeTimestamp,
            logger
        );

        if (result.total === 0) {
            res.json({
                success: true,
                data: {
                    messages: [],
                    agents: [],
                    pagination: {
                        total: 0,
                        limit: limit,
                        offset: offset,
                        hasMore: false
                    }
                }
            });
            return;
        }

        // 应用分页：跳过 offset 条消息
        const paginatedMessages = result.messages.slice(offset);

        logger?.info(`[MessagesRoute] Retrieved ${paginatedMessages.length} messages for session ${sessionId} (total: ${result.total}, offset: ${offset}, limit: ${limit})`);

        res.json({
            success: true,
            data: {
                messages: paginatedMessages,
                agents: result.agents,
                pagination: {
                    total: result.total,
                    limit: limit,
                    offset: offset,
                    hasMore: result.total > offset + paginatedMessages.length  // 是否还有更多历史消息
                }
            }
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[MessagesRoute] Failed to get messages:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve messages'
        });
    }
});

export default router;
