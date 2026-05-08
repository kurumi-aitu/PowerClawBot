import { Router, Request, Response } from 'express';
import { query, validationResult } from 'express-validator';
import { standaloneService } from '@xyxandwxx/autofac';
import {
    IWorkflowPromptContextManager, workflowPromptContextManagerId, ILogger, loggerId,
    AssistantMessage, MessageRole,
    truncateText,
    IPowerClawConfig,
    powerClawConfigId,
    IWorkflowPromptContext
} from '@xyxandwxx/common';
import { authenticateToken } from '../middlewares/authMiddleware.js';
import { HistoryMessage } from '@/data/index.js';

const router = Router();

/**
 * 获取用户的会话历史列表
 * GET /api/messages/history/sessions
 * 注意：必须放在 /:sessionId 路由之前，否则 "history" 会被当作 sessionId 处理
 */
router.get('/history/sessions', authenticateToken, async (req: Request, res: Response) => {
    try {
        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!contextManager) {
            res.status(500).json({
                success: false,
                error: 'Context manager service not available'
            });
            return;
        }

        // 从认证中间件获取用户名
        const username = (req as any).user?.username;
        if (!username) {
            res.status(401).json({
                success: false,
                error: 'User not authenticated'
            });
            return;
        }

        // 获取用户的会话历史列表
        const sessions = await contextManager.getUserHistorySessions(username);

        logger?.debug(`[MessagesRoute] Retrieved ${sessions.length} history sessions for user: ${username}`);

        res.json({
            success: true,
            data: sessions
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[MessagesRoute] Failed to get user history sessions:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve history sessions'
        });
    }
});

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

        const limit = parseInt(req.query.limit as string || '50');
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

        const context : IWorkflowPromptContext | undefined = await contextManager.getContext(sessionId);
        const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);
        if (!context) {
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

        // 从所有 agent 上下文中提取消息
        let allMessages: Array<HistoryMessage> = [];
        const agentsMap = new Map<string, { name: string; description: string }>();

        for (const agentContext of context.agentContexts) {
            const agentName = agentContext.agent?.name || 'default';
            const agentDesc = agentContext.agent?.describe || '';
            if (agentContext.agent) {
                agentsMap.set(agentName, { name: agentName, description: agentDesc });
            }

            const agentMessages = agentContext.messages;
            for (let i = 0; i < agentMessages.length; i++) {
                const msg = agentMessages[i];

                if (msg.role === MessageRole.Assistant) {
                    const assistantMsg = msg as AssistantMessage;
                    if (!assistantMsg.toolCalls || assistantMsg.toolCalls.length === 0) {
                        allMessages.push({
                            role: msg.role,
                            reasonContent: msg.reasonContent,
                            content: msg.content,
                            timestamp: msg.timestamp,
                            id: msg.id,
                            agent: agentName
                        });
                        continue;
                    }

                    // 合并 assistant 的 toolCalls 与后续 tool_result 消息
                    const toolCalls: HistoryMessage['toolCalls'] = assistantMsg.toolCalls.map(tc => {
                        const resultMsg = agentMessages.slice(i + 1).find(
                            m => m.role === MessageRole.ToolResult && (m as any).callId === tc.id
                        ) as any;
                        const success = resultMsg && resultMsg.success !== false;
                        return {
                            toolName: tc.name,
                            args: truncateText(tc.arguments, config!.chatSettings!.toolCallEventMaxChars),
                            status: resultMsg ? (success ? 'success' : 'failed') : 'failed',
                            result: resultMsg ? truncateText(resultMsg.content, config!.chatSettings!.toolCallEventMaxChars) : undefined,
                            error: resultMsg ? (!success ? truncateText(resultMsg.content, config!.chatSettings!.toolCallEventMaxChars) : undefined) : undefined
                        };
                    });

                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        reasonContent: msg.reasonContent,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName,
                        toolCalls
                    });
                } else if (msg.role === MessageRole.ToolResult) {
                    // tool_result 消息已合并到 assistant 消息中，跳过
                    continue;
                } else if (msg.role === MessageRole.AskAgent) {
                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName,
                        fromAgent: (msg as any).fromAgent,
                        toAgent: (msg as any).toAgent
                    });
                } else if (msg.role === MessageRole.AskUser) {
                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName
                    });
                } else if (msg.role === MessageRole.User) {
                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName,
                        documents: (msg as any).documents || []
                    });
                } else {
                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName
                    });
                }
            }
        }

        // 按时间戳升序排序（最早的消息在前）
        allMessages.sort((a, b) => a.timestamp - b.timestamp);

        // 应用 beforeTimestamp 过滤（用于滚动加载更早的消息）
        if (beforeTimestamp !== undefined) {
            allMessages = allMessages.filter(m => m.timestamp < beforeTimestamp);
        }

        const total = allMessages.length;

        // 如果没有指定 offset 和 beforeTimestamp，默认返回最新的消息
        let paginatedMessages: HistoryMessage[];
        let hasMore: boolean;
        let actualOffset: number;

        if (offset === 0 && beforeTimestamp === undefined) {
            // 默认情况：返回最新的 limit 条消息
            actualOffset = Math.max(0, total - limit);
            paginatedMessages = allMessages.slice(actualOffset);
            hasMore = actualOffset > 0; // 如果 offset > 0，说明还有更早的消息
        } else {
            // 明确指定了 offset 或使用 beforeTimestamp 滚动加载
            actualOffset = offset;
            paginatedMessages = allMessages.slice(offset, offset + limit);
            hasMore = total > offset + paginatedMessages.length;
        }

        logger?.info(`[MessagesRoute] Retrieved ${paginatedMessages.length} messages for session ${sessionId} (total: ${total}, offset: ${actualOffset}, limit: ${limit})`);

        res.json({
            success: true,
            data: {
                title: context.title,
                agentGroups: context.agentGroups,
                messages: paginatedMessages,
                agents: Array.from(agentsMap.values()),
                pagination: {
                    total: total,
                    limit: limit,
                    offset: actualOffset,
                    hasMore: hasMore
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

/**
 * 获取会话概览数据
 * GET /api/messages/:sessionId/overview
 */
router.get('/:sessionId/overview', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionIdParam = req.params.sessionId;
        const sessionId = Array.isArray(sessionIdParam) ? sessionIdParam[0] : sessionIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!contextManager) {
            res.status(500).json({
                success: false,
                error: 'Context manager service not available'
            });
            return;
        }

        const context = await contextManager.getContext(sessionId);

        if (!context) {
            logger?.debug(`[MessagesRoute] No context found for session: ${sessionId}`);
            res.json({ success: true, data: null, message: 'No active session' });
            return;
        }

        // 构建会话概览数据
        const overview = {
            tokens: context.tokens,
            startTime: context.startTime,
            endTime: context.endTime,
            usedModels: Array.from(context.usedModels.entries()).map(([modelId, usage]) => ({
                modelId,
                tokensUsage: usage
            })),
            workspaceDir: context.workspaceDir,
            agentContexts: context.agentContexts?.map(agentCtx => ({
                agent: agentCtx.agent ? {
                    name: agentCtx.agent.name,
                    describe: agentCtx.agent.describe
                } : null,
                tokens: agentCtx.tokens,
                tokensUsage: agentCtx.tokensUsage,
                startTime: agentCtx.startTime,
                endTime: agentCtx.endTime,
                messagesCount: agentCtx.messages?.length || 0,
                toolUsage: agentCtx.toolUsage ? {
                    totals: agentCtx.toolUsage.totals,
                    success: Object.fromEntries(agentCtx.toolUsage.success),
                    fail: Object.fromEntries(agentCtx.toolUsage.fail)
                } : undefined,
                skillUsage: agentCtx.skillUsage ? {
                    totals: agentCtx.skillUsage.totals,
                    success: Object.fromEntries(agentCtx.skillUsage.success),
                    fail: Object.fromEntries(agentCtx.skillUsage.fail)
                } : undefined
            })) || []
        };

        logger?.debug(`[MessagesRoute] Session overview sent for: ${sessionId}`);
        res.json({ success: true, data: overview });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[MessagesRoute] Failed to get session overview:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve session overview'
        });
    }
});

/**
 * 删除指定会话中的某条消息
 * DELETE /api/messages/:sessionId/:messageId
 */
router.delete('/:sessionId/:messageId', authenticateToken, async (req: Request, res: Response) => {
    try {
        const sessionIdParam = req.params.sessionId;
        const messageIdParam = req.params.messageId;
        const sessionId = Array.isArray(sessionIdParam) ? sessionIdParam[0] : sessionIdParam;
        const messageId = Array.isArray(messageIdParam) ? messageIdParam[0] : messageIdParam;

        const contextManager = standaloneService.get<IWorkflowPromptContextManager>(workflowPromptContextManagerId);
        const logger = standaloneService.get<ILogger>(loggerId);

        if (!contextManager) {
            res.status(500).json({
                success: false,
                error: 'Context manager service not available'
            });
            return;
        }

        const context = await contextManager.getContext(sessionId);

        if (!context) {
            res.status(404).json({
                success: false,
                error: 'Session not found'
            });
            return;
        }

        // 在所有 agent 上下文中查找并删除该消息
        let messageFound = false;
        for (const agentContext of context.agentContexts) {
            const messageIndex = agentContext.messages.findIndex(m => m.id === messageId);
            if (messageIndex !== -1) {
                agentContext.messages.splice(messageIndex, 1);
                messageFound = true;
                logger?.info(`[MessagesRoute] Deleted message ${messageId} from agent ${agentContext.agent?.name} in session ${sessionId}`);
                break;
            }
        }

        if (!messageFound) {
            res.status(404).json({
                success: false,
                error: 'Message not found'
            });
            return;
        }

        // 保存更新后的上下文
        await contextManager.saveContext(context);

        res.json({
            success: true,
            message: 'Message deleted successfully',
            data: { messageId }
        });

    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[MessagesRoute] Failed to delete message:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete message'
        });
    }
});

export default router;
