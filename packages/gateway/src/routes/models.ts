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
 * 新增单个模型配置
 * POST /models/context
 */
router.post('/context', async (req: Request, res: Response) => {
    try {
        const modelCtx = req.body;

        if (!modelCtx.id || typeof modelCtx.id !== 'string' || modelCtx.id.trim() === '') {
            res.status(400).json({
                success: false,
                error: 'id 为必填项'
            });
            return;
        }

        if (!config) {
            res.status(500).json({
                success: false,
                error: '配置服务不可用'
            });
            return;
        }

        // 清空 APIKeys，需通过专用接口添加
        modelCtx.apiKeys = [];

        try {
            config.addModelContext(modelCtx);
        } catch (error: any) {
            res.status(409).json({
                success: false,
                error: error.message
            });
            return;
        }

        await config.saveConfig();

        logger?.info(`[ModelsRoute] 新增模型配置: ${modelCtx.id}`);
        res.json({
            success: true,
            message: '模型配置添加成功',
            data: modelCtx
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error adding model context:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to add model context'
        });
    }
});

/**
 * 更新单个模型配置（不更新 APIKeys）
 * PUT /models/context/:id
 */
router.put('/context/:id', async (req: Request, res: Response) => {
    try {
        const modelId = req.params.id;
        const modelCtx = { ...req.body, id: modelId };

        if (!config) {
            res.status(500).json({
                success: false,
                error: '配置服务不可用'
            });
            return;
        }

        try {
            config.updateModelContextWithoutApiKeys(modelCtx);
        } catch (error: any) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        await config.saveConfig();

        logger?.info(`[ModelsRoute] 更新模型配置: ${modelId}`);
        res.json({
            success: true,
            message: '模型配置更新成功'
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
 * 删除单个模型配置
 * DELETE /models/context/:id
 */
router.delete('/context/:id', async (req: Request, res: Response) => {
    try {
        const modelId = req.params.id;

        if (!config) {
            res.status(500).json({
                success: false,
                error: '配置服务不可用'
            });
            return;
        }

        try {
            config.removeModelContext(modelId as string);
        } catch (error: any) {
            res.status(404).json({
                success: false,
                error: error.message
            });
            return;
        }

        await config.saveConfig();

        logger?.info(`[ModelsRoute] 删除模型配置: ${modelId}`);
        res.json({
            success: true,
            message: '模型配置删除成功'
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error removing model context:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to remove model context'
        });
    }
});

/**
 * 为指定模型添加 API Key
 * POST /models/context/:id/apikeys
 */
router.post('/context/:id/apikeys', async (req: Request, res: Response) => {
    try {
        const modelId = req.params.id;
        const { apiKey } = req.body;

        if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
            res.status(400).json({
                success: false,
                error: 'apiKey 不能为空'
            });
            return;
        }

        if (!config) {
            res.status(500).json({
                success: false,
                error: '配置服务不可用'
            });
            return;
        }

        const modelContexts = config.useModelContext || [];
        const existingModel = modelContexts.find(ctx => ctx.id === modelId);

        if (!existingModel) {
            res.status(404).json({
                success: false,
                error: '模型不存在'
            });
            return;
        }

        // 检查是否已存在
        if (existingModel.apiKeys.includes(apiKey)) {
            res.status(409).json({
                success: false,
                error: 'API Key 已存在'
            });
            return;
        }

        // 添加 API Key
        existingModel.apiKeys.push(apiKey);

        // 保存配置
        await config.saveConfig();

        logger?.info(`[ModelsRoute] 为模型 ${modelId} 添加了 API Key`);
        res.json({
            success: true,
            message: 'API Key 添加成功'
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error adding API Key:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to add API Key'
        });
    }
});

/**
 * 删除指定模型的 API Key
 * DELETE /models/context/:id/apikeys
 */
router.delete('/context/:id/apikeys', async (req: Request, res: Response) => {
    try {
        const modelId = req.params.id;
        const { apiKey } = req.body;

        if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
            res.status(400).json({
                success: false,
                error: 'apiKey 不能为空'
            });
            return;
        }

        if (!config) {
            res.status(500).json({
                success: false,
                error: '配置服务不可用'
            });
            return;
        }

        const modelContexts = config.useModelContext || [];
        const existingModel = modelContexts.find(ctx => ctx.id === modelId);

        if (!existingModel) {
            res.status(404).json({
                success: false,
                error: '模型不存在'
            });
            return;
        }

        // 查找并删除 API Key
        const keyIndex = existingModel.apiKeys.indexOf(apiKey);
        if (keyIndex === -1) {
            res.status(404).json({
                success: false,
                error: '未找到匹配的 API Key'
            });
            return;
        }

        existingModel.apiKeys.splice(keyIndex, 1);

        // 保存配置
        await config.saveConfig();

        logger?.info(`[ModelsRoute] 从模型 ${modelId} 删除了 API Key`);
        res.json({
            success: true,
            message: 'API Key 删除成功'
        });
    } catch (error) {
        logger?.error('[ModelsRoute] Error removing API Key:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to remove API Key'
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
