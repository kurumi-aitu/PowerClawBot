import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IToolsManager, toolsManagerId, ILogger, loggerId, agentRuntimeId, IAgentRuntime } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const toolsManager = standaloneService.get<IToolsManager>(toolsManagerId);

/**
 * 获取所有工具列表
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const tools = toolsManager?.tools || [];
        res.json({
            success: true,
            data: tools.map(tool => ({
                name: tool.name,
                describe: tool.describe,
                params: tool.params,
                isEnabled: tool.isEnabled,
                toolLibrary: tool.toolLibrary ? {
                    name: tool.toolLibrary.name,
                    describe: tool.toolLibrary.describe,
                    toolsLibraryType: tool.toolLibrary.toolsLibraryType
                } : null
            }))
        });
    } catch (error) {
        logger?.error('[ToolsRoute] Error getting tools:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get tools'
        });
    }
});

/**
 * 获取单个工具详情
 */
router.get('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const tool = await toolsManager?.getTool(name as string);

        if (!tool) {
            res.status(404).json({
                success: false,
                error: 'Tool not found'
            });
            return;
        }

        res.json({
            success: true,
            data: {
                name: tool.name,
                describe: tool.describe,
                params: tool.params,
                isEnabled: tool.isEnabled,
                toolLibrary: tool.toolLibrary ? {
                    name: tool.toolLibrary.name,
                    describe: tool.toolLibrary.describe,
                    toolsLibraryType: tool.toolLibrary.toolsLibraryType
                } : null
            }
        });
    } catch (error) {
        logger?.error('[ToolsRoute] Error getting tool:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get tool'
        });
    }
});

/**
 * 测试工具运行
 * POST /api/tools/:name/test
 */
router.post('/:name/test', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const params = req.body;

        if (!name) {
            res.status(400).json({
                success: false,
                error: 'Tool name is required'
            });
            return;
        }

        // 检查工具是否存在
        const tool = await toolsManager?.getTool(name as string);
        if (!tool) {
            res.status(404).json({
                success: false,
                error: 'Tool not found'
            });
            return;
        }

        // 创建参数 Map
        const argsMap = new Map<string, any>();
        if (params && typeof params === 'object') {
            Object.keys(params).forEach(key => {
                argsMap.set(key, params[key]);
            });
        }

        logger?.info(`[ToolsRoute] Testing tool: ${name} with params:`, params);

        // 执行工具
        // @ts-ignore
        const callResult = await toolsManager?.executeTool({
            toolName : name as string,
            toolCallId: "0001",
            context : undefined as any
        }, argsMap);

        res.json({
            success: true,
            message: 'Tool executed successfully',
            data: callResult
        });
    } catch (error: any) {
        logger?.error('[ToolsRoute] Error testing tool:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to test tool'
        });
    }
});

/**
 * 禁用/启用工具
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
            await toolsManager?.disableTool(name as string);
        } else {
            await toolsManager?.enableTool(name as string);
        }

        res.json({
            success: true,
            message: `Tool ${disabled ? 'disabled' : 'enabled'} successfully`,
            data: { name, disabled }
        });
    } catch (error: any) {
        logger?.error('[ToolsRoute] Error toggling tool:', error);

        if (error?.message?.includes('not found')) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        res.status(500).json({
            success: false,
            error: 'Failed to toggle tool'
        });
    }
});

export default router;
