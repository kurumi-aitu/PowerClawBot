import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { agentMemorySystemId, IAgentBuildMessageContext, IAgentMemorySystem, ILogger, loggerId } from '@xyxandwxx/common';
import { authenticateToken } from '../middlewares/authMiddleware.js';

const router = Router();

/**
 * 获取用户的所有长期记忆列表
 * GET /api/memory
 */
router.get('/', authenticateToken, async (req: Request, res: Response) => {
    try {
        const username = (req as any).user?.username;
        if (!username) {
            res.status(401).json({ success: false, error: 'User not authenticated' });
            return;
        }

        const agentMemorySystem = standaloneService.get<IAgentMemorySystem>(agentMemorySystemId);
        if (!agentMemorySystem) {
            res.status(500).json({ success: false, error: 'Memory system not available' });
            return;
        }

        const memories = await agentMemorySystem.getUserMemorys(username);
        res.json({ success: true, data: memories });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[MemoryRoute] Failed to get user memories:', error);
        res.status(500).json({ success: false, error: 'Failed to get memories' });
    }
});

/**
 * 获取长期记忆详情
 * GET /api/memory/:id
 */
router.get('/:id', authenticateToken, async (req: Request, res: Response) => {
    try {
        const username = (req as any).user?.username;
        if (!username) {
            res.status(401).json({ success: false, error: 'User not authenticated' });
            return;
        }

        const agentMemorySystem = standaloneService.get<IAgentMemorySystem>(agentMemorySystemId);
        if (!agentMemorySystem) {
            res.status(500).json({ success: false, error: 'Memory system not available' });
            return;
        }

        const memoryId = req.params.id as string;
        const content = await agentMemorySystem.getMemoryDetail(memoryId);

        if (content) {
            res.json({ success: true, data: { id: memoryId, content } });
        } else {
            res.status(404).json({ success: false, error: 'Memory not found' });
        }
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[MemoryRoute] Failed to get memory detail:', error);
        res.status(500).json({ success: false, error: 'Failed to get memory detail' });
    }
});

/**
 * 根据用户输入回忆相关记忆
 * POST /api/memory/rememory
 */
router.post('/rememory', authenticateToken, async (req: Request, res: Response) => {
    try {
        const username = (req as any).user?.username;
        if (!username) {
            res.status(401).json({ success: false, error: 'User not authenticated' });
            return;
        }

        const agentMemorySystem = standaloneService.get<IAgentMemorySystem>(agentMemorySystemId);
        if (!agentMemorySystem) {
            res.status(500).json({ success: false, error: 'Memory system not available' });
            return;
        }

        const { agent, userMessage } = req.body;
        if (!agent?.name || !userMessage) {
            res.status(400).json({ success: false, error: 'Missing required fields: agent.name, userMessage' });
            return;
        }

        const context = {
            workflowPromptContext: { username } as any,
            agent,
        } as IAgentBuildMessageContext;

        const memoryPrompt = await agentMemorySystem.rememory(userMessage, context);
        res.json({ success: true, data: memoryPrompt });
    } catch (error) {
        const logger = standaloneService.get<ILogger>(loggerId);
        logger?.error('[MemoryRoute] Failed to rememory:', error);
        res.status(500).json({ success: false, error: 'Failed to rememory' });
    }
});

export default router;
