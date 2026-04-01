import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IToolsManager, toolsManagerId, ILogger, loggerId, messageEngineContextId, IMessageEngineContext } from '@xyxandwxx/common';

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
                toolLibrary: tool.toolLibrary?.name || 'unknown'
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
                toolLibrary: tool.toolLibrary?.name || 'unknown'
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
 */
router.post('/test', async (req: Request, res: Response) => {
    try {
        const { toolName, args } = req.body;

        if (!toolName) {
            res.status(400).json({
                success: false,
                error: 'Tool name is required'
            });
            return;
        }

        // 创建参数 Map
        const argsMap = new Map<string, any>();
        if (args && typeof args === 'object') {
            Object.keys(args).forEach(key => {
                argsMap.set(key, args[key]);
            });
        }

        // @ts-ignore
        const callResult = await toolsManager?.executeTool(undefined, toolName as string, argsMap);

        // 目前先返回一个占位响应
        logger?.warn('[ToolsRoute] Tool test execution not fully implemented yet');

        res.json({
            success: true,
            message: 'Tool test endpoint (execution to be implemented)',
            data: {
                toolName,
                result: callResult
            }
        });
    } catch (error) {
        logger?.error('[ToolsRoute] Error testing tool:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to test tool'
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
