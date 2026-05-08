import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IAgentManager, agentManagerId, ILogger, loggerId, IAgent, ISkill, ISkillManager, ITools, IToolsManager } from '@xyxandwxx/common';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { exportGroup } from '../services/groupExportService.js';
import { checkConflicts, importGroup } from '../services/groupImportService.js';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const agentManager = standaloneService.get<IAgentManager>(agentManagerId);

// 配置文件上传
const upload = multer({
    dest: path.join(process.cwd(), '.tmp', 'uploads'),
    limits: {
        fileSize: 50 * 1024 * 1024 // 50MB
    }
});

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

        // 调用 AgentManager 创建智能体（同时保存到内存和文件系统）
        const createdAgent = await agentManager?.createAgent(agentData as IAgent);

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

        // 合并更新数据，确保包含 name 字段和所有必要的字段
        const updateData: IAgent = {
            name: name as string,
            describe: agentData.describe ?? existingAgent.describe,
            systemPrompt: agentData.systemPrompt ?? existingAgent.systemPrompt,
            models: agentData.models ?? existingAgent.models,
            temperature: agentData.temperature ?? existingAgent.temperature,
            tools: agentData.tools ?? existingAgent.tools,
            skills: agentData.skills ?? existingAgent.skills,
            subAgents: agentData.subAgents ?? existingAgent.subAgents,
            knowledgeIds: agentData.knowledgeIds ?? existingAgent.knowledgeIds,
            icon: agentData.icon ?? existingAgent.icon,
            allowAllAgents: agentData.allowAllAgents ?? existingAgent.allowAllAgents,
            allowAllTools: agentData.allowAllTools ?? existingAgent.allowAllTools,
            allowAllSkills: agentData.allowAllSkills ?? existingAgent.allowAllSkills,
        };

        // 调用 AgentManager 更新智能体（同时更新内存和文件系统）
        const result = await agentManager?.updateAgent(updateData);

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

/**
 * 批量禁用/启用智能体
 */
router.post('/batch/disable', async (req: Request, res: Response) => {
    try {
        const { names, disabled } = req.body;

        if (!Array.isArray(names) || names.length === 0) {
            res.status(400).json({
                success: false,
                error: 'names must be a non-empty array'
            });
            return;
        }

        if (typeof disabled !== 'boolean') {
            res.status(400).json({
                success: false,
                error: 'disabled field must be a boolean'
            });
            return;
        }

        const results = [];
        const errors = [];

        for (const name of names) {
            try {
                if (disabled) {
                    await agentManager?.disableAgent(name);
                } else {
                    await agentManager?.enableAgent(name);
                }
                results.push({ name, success: true });
            } catch (error: any) {
                errors.push({ name, error: error.message });
            }
        }

        res.json({
            success: errors.length === 0,
            message: `${results.length} agents ${disabled ? 'disabled' : 'enabled'} successfully`,
            data: {
                succeeded: results,
                failed: errors
            }
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error batch toggling agents:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to batch toggle agents'
        });
    }
});

/**
 * 批量删除智能体
 */
router.post('/batch/delete', async (req: Request, res: Response) => {
    try {
        const { names } = req.body;

        if (!Array.isArray(names) || names.length === 0) {
            res.status(400).json({
                success: false,
                error: 'names must be a non-empty array'
            });
            return;
        }

        const results = [];
        const errors = [];

        for (const name of names) {
            try {
                await agentManager?.deleteAgent(name);
                results.push({ name, success: true });
            } catch (error: any) {
                errors.push({ name, error: error.message });
            }
        }

        res.json({
            success: errors.length === 0,
            message: `${results.length} agents deleted successfully`,
            data: {
                succeeded: results,
                failed: errors
            }
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error batch deleting agents:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to batch delete agents'
        });
    }
});

/**
 * 克隆智能体
 */
router.post('/:name/clone', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { newName } = req.body;

        if (!newName || typeof newName !== 'string') {
            res.status(400).json({
                success: false,
                error: 'newName is required'
            });
            return;
        }

        // 获取源智能体
        const sourceAgent = await agentManager?.getAgent(name as string);
        if (!sourceAgent) {
            res.status(404).json({
                success: false,
                error: 'Source agent not found'
            });
            return;
        }

        // 创建克隆
        const clonedAgent: IAgent = {
            ...sourceAgent,
            name: newName,
            describe: `${sourceAgent.describe} (克隆)`
        };

        const createdAgent = await agentManager?.createAgent(clonedAgent);

        res.status(201).json({
            success: true,
            message: 'Agent cloned successfully',
            data: createdAgent
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error cloning agent:', error);

        if (error?.message?.includes('已存在')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to clone agent'
        });
    }
});

// ============ 智能体组相关接口 ============

/**
 * 获取所有智能体组
 */
router.get('/groups/list', async (req: Request, res: Response) => {
    try {
        const groups = agentManager?.getGroups() || [];
        res.json({
            success: true,
            data: groups
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error getting groups:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get groups'
        });
    }
});

/**
 * 创建智能体组
 */
router.post('/groups/create', async (req: Request, res: Response) => {
    try {
        const { name, describe, entryAgent } = req.body;

        if (!name || typeof name !== 'string') {
            res.status(400).json({
                success: false,
                error: 'Group name is required'
            });
            return;
        }

        const group = await agentManager?.createGroup(name, describe, entryAgent);
        res.status(201).json({
            success: true,
            message: 'Group created successfully',
            data: group
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error creating group:', error);

        if (error?.message?.includes('已存在')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to create group'
        });
    }
});

/**
 * 更新智能体组信息（全量更新）
 */
router.put('/groups/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { name: newName, describe, entryAgent } = req.body;

        const group = await agentManager?.updateGroup(name as string, {
            name: newName,
            describe,
            entryAgent
        });

        res.json({
            success: true,
            message: 'Group updated successfully',
            data: group
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error updating group:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        if (error?.message?.includes('已存在')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to update group'
        });
    }
});

/**
 * 更新组描述（部分更新）
 */
router.patch('/groups/:name/description', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { describe } = req.body;

        if (typeof describe !== 'string') {
            res.status(400).json({
                success: false,
                error: 'Description must be a string'
            });
            return;
        }

        const group = await agentManager?.updateGroup(name as string, { describe });

        res.json({
            success: true,
            message: 'Group description updated successfully',
            data: group
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error updating group description:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to update group description'
        });
    }
});

/**
 * 更新入口智能体（部分更新）
 */
router.patch('/groups/:name/entry-agent', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { entryAgent } = req.body;

        if (!entryAgent || typeof entryAgent !== 'string') {
            res.status(400).json({
                success: false,
                error: 'Entry agent is required and must be a string'
            });
            return;
        }

        // 验证入口智能体是否存在
        const agent = await agentManager?.getAgent(entryAgent);
        if (!agent) {
            res.status(404).json({
                success: false,
                error: `Entry agent '${entryAgent}' not found`
            });
            return;
        }

        const group = await agentManager?.updateGroup(name as string, { entryAgent });

        res.json({
            success: true,
            message: 'Entry agent updated successfully',
            data: group
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error updating entry agent:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to update entry agent'
        });
    }
});

/**
 * 删除智能体组
 */
router.delete('/groups/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        await agentManager?.deleteGroup(name as string);

        res.json({
            success: true,
            message: 'Group deleted successfully',
            data: { name }
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error deleting group:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to delete group'
        });
    }
});

/**
 * 批量删除智能体组
 */
router.post('/groups/batch/delete', async (req: Request, res: Response) => {
    try {
        const { names } = req.body;

        if (!Array.isArray(names) || names.length === 0) {
            res.status(400).json({
                success: false,
                error: 'names must be a non-empty array'
            });
            return;
        }

        const results = [];
        const errors = [];

        for (const name of names) {
            try {
                await agentManager?.deleteGroup(name);
                results.push({ name, success: true });
            } catch (error: any) {
                errors.push({ name, error: error.message });
            }
        }

        res.json({
            success: errors.length === 0,
            message: `${results.length} groups deleted successfully`,
            data: {
                succeeded: results,
                failed: errors
            }
        });
    } catch (error) {
        logger?.error('[AgentsRoute] Error batch deleting groups:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to batch delete groups'
        });
    }
});

/**
 * 修改组名称
 */
router.put('/groups/:name/rename', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { newName } = req.body;

        if (!newName || typeof newName !== 'string') {
            res.status(400).json({
                success: false,
                error: 'New name is required'
            });
            return;
        }

        const group = await agentManager?.renameGroup(name as string, newName);
        res.json({
            success: true,
            message: 'Group renamed successfully',
            data: group
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error renaming group:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        if (error?.message?.includes('已存在')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to rename group'
        });
    }
});

/**
 * 获取指定组的所有成员
 */
router.get('/groups/:name/members', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const members = await agentManager?.getGroupMembers(name as string);
        res.json({
            success: true,
            data: members
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error getting group members:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to get group members'
        });
    }
});

/**
 * 添加成员到组
 */
router.post('/groups/:name/members', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const { agentName } = req.body;

        if (!agentName || typeof agentName !== 'string') {
            res.status(400).json({
                success: false,
                error: 'Agent name is required'
            });
            return;
        }

        const group = await agentManager?.addMemberToGroup(name as string, agentName);
        res.json({
            success: true,
            message: 'Member added to group successfully',
            data: group
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error adding member to group:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        if (error?.message?.includes('已在')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to add member to group'
        });
    }
});

/**
 * 从组中移除成员
 */
router.delete('/groups/:name/members/:agentName', async (req: Request, res: Response) => {
    try {
        const { name, agentName } = req.params;
        const group = await agentManager?.removeMemberFromGroup(name as string, agentName as string);

        res.json({
            success: true,
            message: 'Member removed from group successfully',
            data: group
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error removing member from group:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to remove member from group'
        });
    }
});

/**
 * 导出智能体组
 * GET /agents/groups/:name/export
 */
router.get('/groups/:name/export', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;

        // 调用导出服务
        const zipPath = await exportGroup(name as string);

        // 验证文件是否存在
        if (!fs.existsSync(zipPath)) {
            logger?.error(`Export file not found: ${zipPath}`);
            res.status(500).json({
                success: false,
                error: 'Export file not found'
            });
            return;
        }

        // 获取文件大小
        const stats = fs.statSync(zipPath);
        logger?.info(`Sending export file: ${zipPath}, size: ${stats.size} bytes`);

        // 设置响应头
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(name as string)}.zip"`);
        res.setHeader('Content-Length', stats.size);

        // 读取文件流并发送
        const fileStream = fs.createReadStream(zipPath);

        fileStream.on('error', (err) => {
            logger?.error(`Error reading export file ${zipPath}:`, err);
            if (!res.headersSent) {
                res.status(500).json({
                    success: false,
                    error: 'Failed to read export file'
                });
            }
        });

        fileStream.pipe(res);

        // 发送完成后删除临时文件
        res.on('finish', () => {
            logger?.info(`Export response sent, deleting temp file: ${zipPath}`);
            fs.unlink(zipPath, (err) => {
                if (err) {
                    logger?.error(`Failed to delete temp file ${zipPath}:`, err);
                } else {
                    logger?.info(`Temp file deleted: ${zipPath}`);
                }
            });
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error exporting group:', error);

        if (error?.message?.includes('不存在')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to export group'
        });
    }
});

/**
 * 检查导入冲突
 * POST /agents/groups/import/check
 */
router.post('/groups/import/check', upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: 'No file uploaded'
            });
            return;
        }

        // 检查冲突
        const conflicts = await checkConflicts(req.file.path);

        // 删除上传的临时文件
        fs.unlink(req.file.path, (err) => {
            if (err) {
                logger?.error(`Failed to delete uploaded file ${req.file!.path}:`, err);
            }
        });

        res.json({
            success: true,
            data: conflicts
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error checking import conflicts:', error);

        // 清理上传的文件
        if (req.file) {
            fs.unlink(req.file.path, () => {});
        }

        res.status(500).json({
            success: false,
            error: error.message || 'Failed to check import conflicts'
        });
    }
});

/**
 * 导入智能体组
 * POST /agents/groups/import
 */
router.post('/groups/import', upload.single('file'), async (req: Request, res: Response) => {
    try {
        if (!req.file) {
            res.status(400).json({
                success: false,
                error: 'No file uploaded'
            });
            return;
        }

        const overwrite = req.body.overwrite === 'true' || req.body.overwrite === true;

        // 执行导入
        await importGroup(req.file.path, overwrite);

        // 删除上传的临时文件
        fs.unlink(req.file.path, (err) => {
            if (err) {
                logger?.error(`Failed to delete uploaded file ${req.file!.path}:`, err);
            }
        });

        res.json({
            success: true,
            message: 'Group imported successfully'
        });
    } catch (error: any) {
        logger?.error('[AgentsRoute] Error importing group:', error);

        // 清理上传的文件
        if (req.file) {
            fs.unlink(req.file.path, () => {});
        }

        // 处理冲突错误
        if (error?.message?.includes('冲突')) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: error.message || 'Failed to import group'
        });
    }
});

export default router;
