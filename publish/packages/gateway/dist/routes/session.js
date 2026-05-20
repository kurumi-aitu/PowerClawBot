import { Router } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { loggerId, workflowPromptContextManagerId } from '@xyxandwxx/common';
const router = Router();
const logger = standaloneService.get(loggerId);
const workflowPromptContextManager = standaloneService.get(workflowPromptContextManagerId);
/**
 * 获取当前活动 session 的上下文信息
 */
router.get('/current', async (req, res) => {
    try {
        // todo 需要传入 sessionId
        const context = await workflowPromptContextManager?.getContext('');
        if (!context) {
            res.json({
                success: true,
                data: null,
                message: 'No active session'
            });
            return;
        }
        // 返回上下文数据
        res.json({
            success: true,
            data: {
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
                    messagesCount: agentCtx.messages?.length || 0
                })) || []
            }
        });
    }
    catch (error) {
        logger?.error('[SessionRoute] Error getting session context:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get session context'
        });
    }
});
export default router;
