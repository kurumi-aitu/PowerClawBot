import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { PowerClawConfig, powerClawConfigId, ILogger, loggerId, staticModelInfos } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const config = standaloneService.get<PowerClawConfig>(powerClawConfigId);

/**
 * 获取所有支持的模型列表
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        res.json({
            success: true,
            data: staticModelInfos
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error getting models:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get models'
        });
    }
});

/**
 * 获取当前使用的模型配置
 */
router.get('/context', async (req: Request, res: Response) => {
    try {
        res.json({
            success: true,
            data: config?.useModelContext || []
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error getting model context:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get model context'
        });
    }
});

/**
 * 更新模型配置
 */
router.put('/context', async (req: Request, res: Response) => {
    try {
        const modelContext = req.body;

        // 验证必填字段
        if (!Array.isArray(modelContext)) {
            res.status(400).json({
                success: false,
                error: 'Model context must be an array'
            });
            return;
        }

        // 验证每个模型配置
        for (const model of modelContext) {
            if (!model.id || !Array.isArray(model.apiKeys) || typeof model.temperature !== 'number') {
                res.status(400).json({
                    success: false,
                    error: 'Invalid model configuration format'
                });
                return;
            }
        }

        // 更新配置
        if (config) {
            config.useModelContext = modelContext;
            await config.saveConfig();
        }

        res.json({
            success: true,
            message: 'Model context updated successfully',
            data: modelContext
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error updating model context:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update model context'
        });
    }
});

export default router;
