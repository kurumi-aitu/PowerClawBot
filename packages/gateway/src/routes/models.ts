import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IPowerClawConfig, powerClawConfigId, ILogger, 
    loggerId, staticModelInfos, addCustomModel, removeCustomModel, 
    updateModelInfo, isBuiltinModel } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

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

/**
 * 新增自定义模型
 */
router.post('/', async (req: Request, res: Response) => {
    try {
        const modelInfo = req.body;

        // 验证必填字段
        const requiredFields = ['id', 'companyName', 'vendor', 'modelName', 'baseUrl', 'supports', 'maxContextTokenLength'];
        for (const field of requiredFields) {
            if (!modelInfo[field]) {
                res.status(400).json({
                    success: false,
                    error: `Missing required field: ${field}`
                });
                return;
            }
        }

        // 验证 supports 是数组
        if (!Array.isArray(modelInfo.supports) || modelInfo.supports.length === 0) {
            res.status(400).json({
                success: false,
                error: 'supports must be a non-empty array'
            });
            return;
        }

        // 添加模型
        addCustomModel(modelInfo);

        // 保存到文件
        config?.saveCustomModels();

        res.json({
            success: true,
            message: 'Model added successfully',
            data: modelInfo
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error adding model:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to add model'
        });
    }
});

/**
 * 更新模型信息
 */
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const modelId: string = req.params.id as string;
        const updates = req.body;

        const success = updateModelInfo(modelId, updates);

        if (!success) {
            res.status(404).json({
                success: false,
                error: 'Model not found'
            });
            return;
        }

        // 保存到文件
        config?.saveCustomModels();

        res.json({
            success: true,
            message: 'Model updated successfully',
            data: staticModelInfos.find(m => m.id === modelId)
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error updating model:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to update model'
        });
    }
});

/**
 * 删除自定义模型（不允许删除内置模型）
 */
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const modelId : string = req.params.id as string;

        // 检查是否为内置模型
        if (isBuiltinModel(modelId)) {
            res.status(403).json({
                success: false,
                error: 'Cannot delete builtin model'
            });
            return;
        }

        // 删除模型
        const success = removeCustomModel(modelId);

        if (!success) {
            res.status(404).json({
                success: false,
                error: 'Model not found'
            });
            return;
        }

        // 保存到文件
        config?.saveCustomModels();

        res.json({
            success: true,
            message: 'Model deleted successfully'
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error deleting model:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to delete model'
        });
    }
});

export default router;
