import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IAgentManager, agentManagerId, ILogger, loggerId, IAgent, ISkill, ISkillManager, ITools, IToolsManager } from '@xyxandwxx/common';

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
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const agentData = req.body;

        // 验证必填字段
        if (!agentData.name || !agentData.describe || !agentData.systemPrompt) {
            res.status(400).json({
                success: false,
                error: 'Name, describe and systemPrompt are required'
            });
            return;
        }

        // 创建智能体对象
        const agent = {
            name: agentData.name,
            describe: agentData.describe,
            systemPrompt: agentData.systemPrompt,
            models: agentData.models,
            temperature: agentData.temperature,
            tools: agentData.tools,
            skills: agentData.skills
        };

        // 调用 AgentManager 创建智能体（同时保存到内存和文件系统）
        const createdAgent = await agentManager?.createAgent(agent);

        res.status(201).json({
            success: true,
            message: 'Agent created successfully',
            data: createdAgent
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error creating agent:', error);

        // 处理已存在的情况
        if (error?.message?.includes('已存在')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to create agent'
        });
    }
});

/**
 * 更新智能体
 */
router.put('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const agentData = req.body;

        // 先读取现有的智能体
        const existingAgent = await agentManager?.getAgent(name as string);

        if (!existingAgent) {
            res.status(404).json({
                success: false,
                error: 'Agent not found'
            });
            return;
        }

        // 合并更新的字段，保持原有值如果没有提供新值
        // @ts-ignore
        const updatedAgent : IAgent = {
            name: name as string, // 名称不可修改，使用路径参数
            describe: agentData.describe !== undefined ? agentData.describe : existingAgent.describe,
            systemPrompt: agentData.systemPrompt !== undefined ? agentData.systemPrompt : existingAgent.systemPrompt,
            models: agentData.models !== undefined ? agentData.models : existingAgent.models,
            temperature: agentData.temperature !== undefined ? agentData.temperature : existingAgent.temperature,
            tools: agentData.tools !== undefined ? agentData.tools : existingAgent.tools,
            skills: agentData.skills !== undefined ? agentData.skills : existingAgent.skills,
        };

        // 调用 AgentManager 更新智能体（同时更新内存和文件系统）
        const result = await agentManager?.updateAgent(updatedAgent);

        res.json({
            success: true,
            message: 'Agent updated successfully',
            data: result
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error updating agent:', error);

        // 处理不存在的情况
        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to update agent'
        });
    }
});

/**
 * 删除智能体
 */
router.delete('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;

        // 调用 AgentManager 删除智能体（同时删除内存和文件系统）
        await agentManager?.deleteAgent(name as string);

        res.json({
            success: true,
            message: 'Agent deleted successfully',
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

/**
 * 禁用/启用智能体
 */
router.post('/:name/disable', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { disabled } = req.body;

        if (typeof disabled !== 'boolean') {
            res.status(400).json({
                success: false,
                error: 'disabled field must be a boolean'
            });
            return;
        }

        if (disabled) {
            await agentManager?.disableAgent(name as string);
        } else {
            await agentManager?.enableAgent(name as string);
        }

        res.json({
            success: true,
            message: `Agent ${disabled ? 'disabled' : 'enabled'} successfully`,
            data: { name, disabled }
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error toggling agent:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to toggle agent'
        });
    }
});

export default router;
