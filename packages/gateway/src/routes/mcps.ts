import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IToolsManager, toolsManagerId, ILogger, loggerId, IPowerClawConfig, powerClawConfigId, type MCPClientConfig } from '@xyxandwxx/common';
import { readMcpConfig, writeMcpConfig } from '../utils/mcpConfig.js';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const toolsManager = standaloneService.get<IToolsManager>(toolsManagerId);
const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

/**
 * 获取所有MCP服务列表（包含连接状态）
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const mcpManager = toolsManager?.getMcpManager();
        if (!mcpManager) {
            res.status(500).json({
                success: false,
                error: 'MCP Manager not initialized'
            });
            return;
        }

        // 读取配置文件
        const mcpConfig = await readMcpConfig(config!.rootDir);

        // 获取所有服务状态
        const allStatus = mcpManager.getAllServiceStatus();

        // 合并配置和状态
        const services = Object.entries(mcpConfig.mcpServers).map(([name, serviceConfig]) => ({
            name,
            config: serviceConfig,
            status: allStatus[name] || { connected: false, error: '未加载' }
        }));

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

        const mcpManager = toolsManager?.getMcpManager();
        if (!mcpManager) {
            res.status(500).json({
                success: false,
                error: 'MCP Manager not initialized'
            });
            return;
        }

        // 读取当前配置
        const mcpConfig = await readMcpConfig(config!.rootDir);

        // 检查服务是否已存在
        if (mcpConfig.mcpServers[name]) {
            res.status(409).json({
                success: false,
                error: `Service ${name} already exists`
            });
            return;
        }

        // 补充必要字段
        const fullConfig: MCPClientConfig = {
            ...serviceConfig,
            name,
            describe: serviceConfig.describe || ''
        };

        // 尝试添加服务
        const result = await mcpManager.addService(name, fullConfig);

        // 无论连接成功与否，都保存配置
        mcpConfig.mcpServers[name] = fullConfig;
        await writeMcpConfig(config!.rootDir, mcpConfig);

        if (result.success) {
            // 重新加载工具列表
            const newTools = mcpManager.getToolLibrarys();
            logger?.info(`MCP service ${name} added successfully with ${newTools.length} tool libraries`);

            res.json({
                success: true,
                message: 'MCP service added successfully',
                data: { name, connected: true }
            });
        } else {
            // 连接失败，但配置已保存
            res.json({
                success: true,
                message: 'MCP service configuration saved, but connection failed',
                warning: result.error,
                data: { name, connected: false, error: result.error }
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

        const mcpManager = toolsManager?.getMcpManager();
        if (!mcpManager) {
            res.status(500).json({
                success: false,
                error: 'MCP Manager not initialized'
            });
            return;
        }

        // 读取当前配置
        const mcpConfig = await readMcpConfig(config!.rootDir);

        // 检查服务是否存在
        if (!mcpConfig.mcpServers[name]) {
            res.status(404).json({
                success: false,
                error: `Service ${name} not found`
            });
            return;
        }

        // 补充必要字段
        const fullConfig: MCPClientConfig = {
            ...serviceConfig,
            name,
            describe: serviceConfig.describe || ''
        };

        // 尝试更新服务
        const result = await mcpManager.updateService(name, fullConfig);

        // 无论连接成功与否，都保存配置
        mcpConfig.mcpServers[name] = fullConfig;
        await writeMcpConfig(config!.rootDir, mcpConfig);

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

        const mcpManager = toolsManager?.getMcpManager();
        if (!mcpManager) {
            res.status(500).json({
                success: false,
                error: 'MCP Manager not initialized'
            });
            return;
        }

        // 读取当前配置
        const mcpConfig = await readMcpConfig(config!.rootDir);

        // 检查服务是否存在
        if (!mcpConfig.mcpServers[name]) {
            res.status(404).json({
                success: false,
                error: `Service ${name} not found`
            });
            return;
        }

        // 断开服务连接
        await mcpManager.removeService(name);

        // 从配置文件中删除
        delete mcpConfig.mcpServers[name];
        await writeMcpConfig(config!.rootDir, mcpConfig);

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

        const mcpManager = toolsManager?.getMcpManager();
        if (!mcpManager) {
            res.status(500).json({
                success: false,
                error: 'MCP Manager not initialized'
            });
            return;
        }

        // 读取配置
        const mcpConfig = await readMcpConfig(config!.rootDir);
        const serviceConfig = mcpConfig.mcpServers[name];

        if (!serviceConfig) {
            res.status(404).json({
                success: false,
                error: `Service ${name} not found in configuration`
            });
            return;
        }

        // 尝试重新连接
        const result = await mcpManager.updateService(name, serviceConfig);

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
