import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IToolsManager, toolsManagerId, ILogger, loggerId, type MCPClientConfig } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const toolsManager = standaloneService.get<IToolsManager>(toolsManagerId);

/**
 * 获取所有MCP服务列表（包含连接状态）
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        if (!toolsManager) {
            res.status(500).json({
                success: false,
                error: 'Tools Manager not initialized'
            });
            return;
        }

        // 从 ToolsManager 获取所有服务
        const services = await toolsManager.getAllMcpServices();

        res.json({
            success: true,
            data: services
        });
    } catch (error: any) {
        logger?.error('[McpsRoute] Error getting MCP services:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to get MCP services'
        });
    }
});

/**
 * 添加新的MCP服务
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const { name, config: serviceConfig } = req.body;

        if (!name || !serviceConfig) {
            res.status(400).json({
                success: false,
                error: 'name and config are required'
            });
            return;
        }

        // 验证必填字段
        if (!serviceConfig.transportType) {
            res.status(400).json({
                success: false,
                error: 'transportType is required in config'
            });
            return;
        }

        if (!toolsManager) {
            res.status(500).json({
                success: false,
                error: 'Tools Manager not initialized'
            });
            return;
        }

        // 补充必要字段
        const fullConfig: MCPClientConfig = {
            ...serviceConfig,
            name,
            describe: serviceConfig.describe || ''
        };

        try {
            // 尝试添加服务（会自动保存配置）
            await toolsManager.appendMcpClient(fullConfig);

            logger?.info(`MCP service ${name} added successfully`);

            res.json({
                success: true,
                message: 'MCP service added successfully',
                data: { name, connected: true }
            });
        } catch (error: any) {
            // 连接失败（配置已保存）
            logger?.warn(`MCP service ${name} added to config but connection failed: ${error.message}`);

            res.json({
                success: true,
                message: 'MCP service configuration saved, but connection failed',
                warning: error.message,
                data: { name, connected: false, error: error.message }
            });
        }
    } catch (error: any) {
        logger?.error('[McpsRoute] Error adding MCP service:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to add MCP service'
        });
    }
});

/**
 * 更新MCP服务配置
 */
router.put('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;
        const serviceConfig = req.body;

        if (!serviceConfig || !serviceConfig.transportType) {
            res.status(400).json({
                success: false,
                error: 'Valid config with transportType is required'
            });
            return;
        }

        if (!toolsManager) {
            res.status(500).json({
                success: false,
                error: 'Tools Manager not initialized'
            });
            return;
        }

        // 补充必要字段
        const fullConfig: MCPClientConfig = {
            ...serviceConfig,
            name,
            describe: serviceConfig.describe || ''
        };

        // 尝试更新服务（会自动保存配置）
        const result = await toolsManager.updateMcpClient(fullConfig.name, fullConfig);

        if (result.success) {
            res.json({
                success: true,
                message: 'MCP service updated successfully',
                data: { name, connected: true }
            });
        } else {
            // 连接失败，但配置已保存
            res.json({
                success: true,
                message: 'MCP service configuration updated, but connection failed',
                warning: result.error,
                data: { name, connected: false, error: result.error }
            });
        }
    } catch (error: any) {
        logger?.error('[McpsRoute] Error updating MCP service:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update MCP service'
        });
    }
});

/**
 * 删除MCP服务
 */
router.delete('/:name', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;

        if (!toolsManager) {
            res.status(500).json({
                success: false,
                error: 'Tools Manager not initialized'
            });
            return;
        }

        // 删除服务（会自动从配置文件中删除）
        await toolsManager.removeMcpClient(name as string);

        res.json({
            success: true,
            message: `MCP service ${name} deleted successfully`
        });
    } catch (error: any) {
        logger?.error('[McpsRoute] Error deleting MCP service:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to delete MCP service'
        });
    }
});

/**
 * 重新加载指定MCP服务
 */
router.post('/:name/reload', async (req: Request, res: Response) => {
    try {
        const { name } = req.params;

        if (!toolsManager) {
            res.status(500).json({
                success: false,
                error: 'Tools Manager not initialized'
            });
            return;
        }

        // 获取当前服务配置
        const services = await toolsManager.getAllMcpServices();
        const service = services.find(s => s.name === name);

        if (!service) {
            res.status(404).json({
                success: false,
                error: `Service ${name} not found in configuration`
            });
            return;
        }

        // 尝试重新连接（使用已保存的配置）
        const result = await toolsManager.updateMcpClient(service.config.name, service.config);

        if (result.success) {
            res.json({
                success: true,
                message: `MCP service ${name} reloaded successfully`,
                data: { name, connected: true }
            });
        } else {
            res.json({
                success: false,
                error: `Failed to reload service: ${result.error}`,
                data: { name, connected: false, error: result.error }
            });
        }
    } catch (error: any) {
        logger?.error('[McpsRoute] Error reloading MCP service:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to reload MCP service'
        });
    }
});

export default router;
