import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { PowerClawConfig, powerClawConfigId, ILogger, loggerId } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const config = standaloneService.get<PowerClawConfig>(powerClawConfigId);

/**
 * 获取配置信息
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        // console.log('request config:', config);
        res.json({
            success: true,
            data: {
                knowledgeRagConfig: config?.knowledgeRagConfig,
                systemRuntimeInfo: config?.systemRuntimeInfo,
                useModelContext: config?.useModelContext || [],
                version: config?.version
            }
        });
    } catch (error) {
        logger?.error('[ConfigRoute] Error getting config:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get config'
        });
    }
});

/**
 * 更新配置信息
 */
router.put('/', async (req: Request, res: Response) => {
    try {
        const updates = req.body;

        // 更新知识检索配置
        if (updates.knowledgeRagConfig && config) {
            config.knowledgeRagConfig = {
                ...config.knowledgeRagConfig,
                ...updates.knowledgeRagConfig
            };
        }

        // 更新模型配置
        if (updates.useModelContext && config) {
            config.useModelContext = updates.useModelContext;
        }

        // 保存配置
        await config?.saveConfig();

        res.json({
            success: true,
            message: 'Config updated successfully',
            data: {
                rootDir: config?.rootDir,
                knowledgeRagConfig: config?.knowledgeRagConfig,
                systemRuntimeInfo: config?.systemRuntimeInfo,
                useModelContext: config?.useModelContext || [],
                version: config?.version
            }
        });
    } catch (error) {
        logger?.error('[ConfigRoute] Error updating config:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update config'
        });
    }
});

export default router;
