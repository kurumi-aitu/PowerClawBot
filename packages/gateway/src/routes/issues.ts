import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IWorkflowPromptContextManager, workflowPromptContextManagerId, ILogger, loggerId, IMessageBusManager, messageBusId } from '@xyxandwxx/common';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();

// ==================== 辅助函数 ====================

function generateBoardId(): string {
    return `ib_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

// ==================== 看板 CRUD ====================

/**
 * 获取当前会话的所有问题看板
 * GET /api/issues/boards
 * 查询参数：
 * - sessionId: 会话ID（必填）
 */
router.get('/boards', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string;
        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.json({ success: true, data: [] });
            return;
        }

        const boards = (context.issureBoards || []).map(board => ({
            issueBoardId: board.issueBoardId,
            title: board.title,
            describe: board.describe,
            createTime: board.createTime,
            subscribes: board.subscribes,
            messageCount: board.messages?.length || 0
        }));

        logger?.debug(`[IssuesRoute] Retrieved ${boards.length} boards for session: ${sessionId}`);
        res.json({ success: true, data: boards });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to get boards:', error);
        res.status(500).json({ success: false, error: 'Failed to get issue boards' });
    }
});

/**
 * 获取单个问题看板详情
 * GET /api/issues/boards/:boardId
 * 查询参数：
 * - sessionId: 会话ID（必填）
 */
router.get('/boards/:boardId', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string;
        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }

        const boardIdParam = req.params.boardId;
        const boardId = Array.isArray(boardIdParam) ? boardIdParam[0] : boardIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const board = (context.issureBoards || []).find(b => b.issueBoardId === boardId);
        if (!board) {
            res.status(404).json({ success: false, error: 'Issue board not found' });
            return;
        }

        res.json({
            success: true,
            data: {
                issueBoardId: board.issueBoardId,
                title: board.title,
                describe: board.describe,
                createTime: board.createTime,
                subscribes: board.subscribes,
                messageCount: board.messages?.length || 0
            }
        });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to get board:', error);
        res.status(500).json({ success: false, error: 'Failed to get issue board' });
    }
});

/**
 * 创建问题看板
 * POST /api/issues/boards
 * Body:
 * - sessionId: 会话ID（必填）
 * - title: 看板标题（必填）
 * - describe: 看板描述（可选）
 */
router.post('/boards', authenticateToken, async (req: Request, res: Response) => {
    try {
        const { sessionId, title, describe } = req.body;

        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }
        if (!title || typeof title !== 'string' || !title.trim()) {
            res.status(400).json({ success: false, error: 'title is required' });
            return;
        }

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const boardId = generateBoardId();
        const newBoard = {
            issueBoardId: boardId,
            title: title.trim(),
            describe: describe?.trim() || '',
            createTime: Date.now(),
            messages: [],
            subscribes: []
        };

        context.issureBoards.push(newBoard);
        context.issureBoardMessageQueue[boardId] = [];
        context.issureBoardExecuteStack[boardId] = [];

        await contextManager.saveContext(context);

        logger?.info(`[IssuesRoute] Created board: ${boardId}, title: ${title}`);
        res.json({ success: true, data: newBoard });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to create board:', error);
        res.status(500).json({ success: false, error: 'Failed to create issue board' });
    }
});

/**
 * 更新问题看板
 * PUT /api/issues/boards/:boardId
 * Body:
 * - sessionId: 会话ID（必填）
 * - title: 看板标题（可选）
 * - describe: 看板描述（可选）
 */
router.put('/boards/:boardId', authenticateToken, async (req: Request, res: Response) => {
    try {
        const { sessionId, title, describe } = req.body;

        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }

        const boardIdParam = req.params.boardId;
        const boardId = Array.isArray(boardIdParam) ? boardIdParam[0] : boardIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const board = (context.issureBoards || []).find(b => b.issueBoardId === boardId);
        if (!board) {
            res.status(404).json({ success: false, error: 'Issue board not found' });
            return;
        }

        if (title !== undefined) {
            if (typeof title !== 'string' || !title.trim()) {
                res.status(400).json({ success: false, error: 'title cannot be empty' });
                return;
            }
            board.title = title.trim();
        }
        if (describe !== undefined) {
            board.describe = describe?.trim() || '';
        }

        await contextManager.saveContext(context);

        logger?.info(`[IssuesRoute] Updated board: ${boardId}`);
        res.json({
            success: true,
            data: {
                issueBoardId: board.issueBoardId,
                title: board.title,
                describe: board.describe,
                createTime: board.createTime,
                subscribes: board.subscribes,
                messageCount: board.messages?.length || 0
            }
        });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to update board:', error);
        res.status(500).json({ success: false, error: 'Failed to update issue board' });
    }
});

/**
 * 删除问题看板
 * DELETE /api/issues/boards/:boardId
 * 查询参数：
 * - sessionId: 会话ID（必填）
 */
router.delete('/boards/:boardId', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string;
        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }

        const boardIdParam = req.params.boardId;
        const boardId = Array.isArray(boardIdParam) ? boardIdParam[0] : boardIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const index = (context.issureBoards || []).findIndex(b => b.issueBoardId === boardId);
        if (index === -1) {
            res.status(404).json({ success: false, error: 'Issue board not found' });
            return;
        }

        context.issureBoards.splice(index, 1);
        delete context.issureBoardMessageQueue[boardId];
        delete context.issureBoardExecuteStack[boardId];

        await contextManager.saveContext(context);

        logger?.info(`[IssuesRoute] Deleted board: ${boardId}`);
        res.json({ success: true, message: 'Issue board deleted' });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to delete board:', error);
        res.status(500).json({ success: false, error: 'Failed to delete issue board' });
    }
});

// ==================== 订阅管理 ====================

/**
 * 获取看板的订阅者列表
 * GET /api/issues/boards/:boardId/subscribes
 * 查询参数：
 * - sessionId: 会话ID（必填）
 */
router.get('/boards/:boardId/subscribes', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string;
        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }

        const boardIdParam = req.params.boardId;
        const boardId = Array.isArray(boardIdParam) ? boardIdParam[0] : boardIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const board = (context.issureBoards || []).find(b => b.issueBoardId === boardId);
        if (!board) {
            res.status(404).json({ success: false, error: 'Issue board not found' });
            return;
        }

        res.json({ success: true, data: board.subscribes });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to get subscribes:', error);
        res.status(500).json({ success: false, error: 'Failed to get subscribes' });
    }
});

/**
 * 添加订阅者到看板
 * POST /api/issues/boards/:boardId/subscribes
 * Body:
 * - sessionId: 会话ID（必填）
 * - name: 智能体名称（必填）
 * - type: 智能体类型 'agent' | 'group'（必填）
 */
router.post('/boards/:boardId/subscribes', authenticateToken, async (req: Request, res: Response) => {
    try {
        const { sessionId, name, type } = req.body;

        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }
        if (!name || typeof name !== 'string' || !name.trim()) {
            res.status(400).json({ success: false, error: 'name is required' });
            return;
        }
        if (!type || !['agent', 'group'].includes(type)) {
            res.status(400).json({ success: false, error: 'type must be "agent" or "group"' });
            return;
        }

        const boardIdParam = req.params.boardId;
        const boardId = Array.isArray(boardIdParam) ? boardIdParam[0] : boardIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const board = (context.issureBoards || []).find(b => b.issueBoardId === boardId);
        if (!board) {
            res.status(404).json({ success: false, error: 'Issue board not found' });
            return;
        }

        // 检查是否已订阅
        const alreadySubscribed = board.subscribes.some(s => s.name === name.trim() && s.type === type);
        if (alreadySubscribed) {
            res.status(409).json({ success: false, error: 'Already subscribed' });
            return;
        }

        const subscriber = { name: name.trim(), type };
        board.subscribes.push(subscriber);

        // 确保执行堆栈中有该订阅者的条目
        if (!context.issureBoardExecuteStack[boardId]) {
            context.issureBoardExecuteStack[boardId] = [];
        }
        const existingStack = context.issureBoardExecuteStack[boardId].find(
            s => s.runAgentInfo.name === name.trim() && s.runAgentInfo.type === type
        );
        if (!existingStack) {
            context.issureBoardExecuteStack[boardId].push({
                runAgentInfo: subscriber,
                stack: []
            });
        }

        await contextManager.saveContext(context);

        logger?.info(`[IssuesRoute] Added subscriber ${name}(${type}) to board: ${boardId}`);
        res.json({ success: true, data: subscriber });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to add subscriber:', error);
        res.status(500).json({ success: false, error: 'Failed to add subscriber' });
    }
});

/**
 * 移除看板的订阅者
 * DELETE /api/issues/boards/:boardId/subscribes/:subscriberName
 * 查询参数：
 * - sessionId: 会话ID（必填）
 * - type: 智能体类型 'agent' | 'group'（必填）
 */
router.delete('/boards/:boardId/subscribes/:subscriberName', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string;
        const type = req.query.type as string;

        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }
        if (!type || !['agent', 'group'].includes(type)) {
            res.status(400).json({ success: false, error: 'type must be "agent" or "group"' });
            return;
        }

        const boardIdParam = req.params.boardId;
        const boardId = Array.isArray(boardIdParam) ? boardIdParam[0] : boardIdParam;
        const subscriberNameParam = req.params.subscriberName;
        const subscriberName = Array.isArray(subscriberNameParam) ? subscriberNameParam[0] : subscriberNameParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const board = (context.issureBoards || []).find(b => b.issueBoardId === boardId);
        if (!board) {
            res.status(404).json({ success: false, error: 'Issue board not found' });
            return;
        }

        const subIndex = board.subscribes.findIndex(s => s.name === subscriberName && s.type === type);
        if (subIndex === -1) {
            res.status(404).json({ success: false, error: 'Subscriber not found' });
            return;
        }

        board.subscribes.splice(subIndex, 1);

        // 清理执行堆栈中该订阅者的条目
        if (context.issureBoardExecuteStack[boardId]) {
            const stackIndex = context.issureBoardExecuteStack[boardId].findIndex(
                s => s.runAgentInfo.name === subscriberName && s.runAgentInfo.type === type
            );
            if (stackIndex !== -1) {
                context.issureBoardExecuteStack[boardId].splice(stackIndex, 1);
            }
        }

        await contextManager.saveContext(context);

        logger?.info(`[IssuesRoute] Removed subscriber ${subscriberName}(${type}) from board: ${boardId}`);
        res.json({ success: true, message: 'Subscriber removed' });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to remove subscriber:', error);
        res.status(500).json({ success: false, error: 'Failed to remove subscriber' });
    }
});

// ==================== 消息 ====================

/**
 * 获取指定问题看板的消息列表
 * GET /api/issues/boards/:boardId/messages
 * 查询参数：
 * - sessionId: 会话ID（必填）
 * - subscriber: 按订阅者名称过滤（可选）
 */
router.get('/boards/:boardId/messages', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionId = req.query.sessionId as string;
        const subscriber = req.query.subscriber as string | undefined;

        if (!sessionId) {
            res.status(400).json({ success: false, error: 'sessionId is required' });
            return;
        }

        const boardIdParam = req.params.boardId;
        const boardId = Array.isArray(boardIdParam) ? boardIdParam[0] : boardIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        const context = await contextManager.getContext(sessionId);
        if (!context) {
            res.status(404).json({ success: false, error: 'Session not found' });
            return;
        }

        const board = (context.issureBoards || []).find(b => b.issueBoardId === boardId);
        if (!board) {
            res.status(404).json({ success: false, error: 'Issue board not found' });
            return;
        }

        let messages = board.messages || [];

        // 按订阅者过滤
        if (subscriber) {
            messages = messages.filter(m => {
                const runAgentInfo = (m as any).runAgentInfo;
                if (runAgentInfo && runAgentInfo.name === subscriber) {
                    return true;
                }
                return false;
            });
        }

        logger?.debug(`[IssuesRoute] Retrieved ${messages.length} messages for board: ${boardId}`);
        res.json({
            success: true,
            data: {
                board: {
                    issueBoardId: board.issueBoardId,
                    title: board.title,
                    describe: board.describe,
                    subscribes: board.subscribes
                },
                messages
            }
        });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[IssuesRoute] Failed to get board messages:', error);
        res.status(500).json({ success: false, error: 'Failed to get board messages' });
    }
});

export default router;
