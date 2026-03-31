import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IAgentManager, agentManagerId, ILogger, loggerId } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const agentManager = standaloneService.get<IAgentManager>(agentManagerId);

/**
 * 获取所有智能体列表
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const agents = agentManager?.agents || [];
        res.json({
            success: true,
            data: agents
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error getting agents:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get agents'
        });
    }
});

/**
 * 获取单个智能体详情
 */
router.get('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const agent = await agentManager?.getAgent(name as string);

        if (!agent) {
            res.status(404).json({
                success: false,
                error: 'Agent not found'
            });
            return;
        }

        res.json({
            success: true,
            data: agent
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error getting agent:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get agent'
        });
    }
});

/**
 * 创建智能体
 * TODO: 需要实现智能体的持久化保存
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const agentData = req.body;

        // 验证必填字段
        if (!agentData.name || !agentData.describe) {
            res.status(400).json({
                success: false,
                error: 'Name and describe are required'
            });
            return;
        }

        // TODO: 实现智能体创建逻辑
        
        // 这里需要将智能体保存到文件系统
        logger?.warn('[AgentsRoute] Create agent not fully implemented yet');

        res.json({
            success: true,
            message: 'Agent creation endpoint (to be implemented)',
            data: agentData
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error creating agent:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to create agent'
        });
    }
});

/**
 * 更新智能体
 * TODO: 需要实现智能体的持久化更新
 */
router.put('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const agentData = req.body;

        // TODO: 实现智能体更新逻辑
        logger?.warn('[AgentsRoute] Update agent not fully implemented yet');

        res.json({
            success: true,
            message: 'Agent update endpoint (to be implemented)',
            data: { name, ...agentData }
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error updating agent:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update agent'
        });
    }
});

/**
 * 删除智能体
 * TODO: 需要实现智能体的持久化删除
 */
router.delete('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;

        // TODO: 实现智能体删除逻辑
        logger?.warn('[AgentsRoute] Delete agent not fully implemented yet');

        res.json({
            success: true,
            message: 'Agent delete endpoint (to be implemented)',
            data: { name }
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error deleting agent:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete agent'
        });
    }
});

export default router;
