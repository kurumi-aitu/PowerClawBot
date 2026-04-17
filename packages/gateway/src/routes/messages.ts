import { Router, Request, Response } from 'express';
import { query, validationResult } from 'express-validator';
import { standaloneService } from '@xyxandwxx/autofac';
import {
    IWorkflowPromptContextManager, workflowPromptContextManagerId, ILogger, loggerId,
    UserMessage, AskAgentMessage, AssistantMessage, ToolResultMessage, AskUserMessage,
    MessageRole
} from '@xyxandwxx/common';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();
/**
 * 历史消息, 不需要展示 CommandMessage 和 OptionMessage 消息
 */
export interface HistoryMessage {
    /**
     * 消息角色
     */
    role: MessageRole;
    /**
     * 消息内容
     */
    content: string;
    /**
     * 推理的消息内容
     */
    reasonContent?: string;
    /**
     * 消息时间戳
     */
    timestamp: number;
    /**
     * 消息ID
     */
    id: string;
    /**
     * 当 role = MessageRole.AskAgent 时，该字段是`询问智能体`
     */
    fromAgent?: string;
    /**
     * 当 role = MessageRole.AskAgent 时，该字段是`被询问智能体`
     */
    toAgent?: string;
    /**
     * 函数调用列表, 当 role = MessageRole.Assistant 时，该字段是函数调用列表
     */
    callFunctions?: Array<{
        /**
         * 函数名称
         */
        name: string;
        /**
         * 函数参数
         */
        arguments: string;
        /**
         * 是否成功调用函数
         */
        success: boolean;
        /**
         * 函数调用结果
         */
        result?: string;
    }>;
    /**
     * 当 role = MessageRole.Assistant 时，该字段是`智能体的名称`, 如果是 AskUser 则是表示哪个`智能体` 来询问用户的
     */
    agent?: string;
}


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

        const context = await contextManager.getContext(sessionId);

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
                    const callFunctions: HistoryMessage['callFunctions'] = assistantMsg.toolCalls.map(tc => {
                        const resultMsg = agentMessages.slice(i + 1).find(
                            m => {
                                if(m.role !== MessageRole.ToolResult) {
                                    return false;
                                }
                                const toolResultMsg = m as ToolResultMessage;
                                return toolResultMsg.callId === tc.id;
                            }
                        ) as ToolResultMessage | undefined;
                        return {
                            name: tc.name,
                            arguments: tc.arguments,
                            success: resultMsg ? resultMsg.success : false,
                            result: resultMsg ? resultMsg.content : undefined
                        };
                    });

                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        reasonContent: msg.reasonContent,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName,
                        callFunctions
                    });
                } else if (msg instanceof ToolResultMessage) {
                    // tool_result 消息已合并到 assistant 消息中，跳过
                    continue;
                } else if (msg instanceof AskAgentMessage) {
                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName,
                        fromAgent: msg.fromAgent,
                        toAgent: msg.toAgent
                    });
                } else if (msg instanceof AskUserMessage) {
                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName
                    });
                } else if (msg instanceof UserMessage) {
                    allMessages.push({
                        role: msg.role,
                        content: msg.content,
                        timestamp: msg.timestamp,
                        id: msg.id,
                        agent: agentName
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
        const paginatedMessages = allMessages.slice(offset, offset + limit);
        const hasMore = total > offset + paginatedMessages.length;

        logger?.info(`[MessagesRoute] Retrieved ${paginatedMessages.length} messages for session ${sessionId} (total: ${total}, offset: ${offset}, limit: ${limit})`);

        res.json({
            success: true,
            data: {
                messages: paginatedMessages,
                agents: Array.from(agentsMap.values()),
                pagination: {
                    total: total,
                    limit: limit,
                    offset: offset,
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

export default router;
