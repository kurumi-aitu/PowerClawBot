import { Router, Request, Response } from 'express';
import { standaloneService } from '@xyxandwxx/autofac';
import { IPowerClawConfig, powerClawConfigId, ILogger, loggerId } from '@xyxandwxx/common';

const router = Router();
const logger = standaloneService.get<ILogger>(loggerId);
const config = standaloneService.get<IPowerClawConfig>(powerClawConfigId);

/**
 * 对 API Key 进行脱敏处理，保留前4位和后4位，中间用 * 替换
 */
function maskApiKey(apiKey: string | undefined): string | undefined {
    if (!apiKey || apiKey.length <= 8) {
        return apiKey;
    }
    const start = apiKey.substring(0, 4);
    const end = apiKey.substring(apiKey.length - 4);
    const masked = '*'.repeat(apiKey.length - 8);
    return `${start}${masked}${end}`;
}

/**
 * 对配置中的所有 API Key 进行脱敏
 */
function maskConfigApiKeys(config: any): any {
    if (!config) {
        return config;
    }

    const masked = { ...config };

    // 对模型配置中的 API Key 脱敏
    if (config.useModelContext) {
        masked.useModelContext = config.useModelContext.map((model: any) => ({
            ...model,
            apiKey: maskApiKey(model.apiKey)
        }));
    }

    // 对知识检索配置中的 OpenAI API Key 脱敏
    if (config.knowledgeRagConfig?.openaiApiKey) {
        masked.knowledgeRagConfig = {
            ...config.knowledgeRagConfig,
            openaiApiKey: maskApiKey(config.knowledgeRagConfig.openaiApiKey)
        };
    }

    return masked;
}

/**
 * 获取配置信息
 */
router.get('/', async (req: Request, res: Response) => {
    try {
        const configData = {
            knowledgeRagConfig: config?.knowledgeRagConfig,
            systemRuntimeInfo: config?.systemRuntimeInfo,
            useModelContext: config?.useModelContext || [],
            version: config?.version,
            contextCompactStrategyConfig: config?.contextCompactStrategyConfig,
            toolCallConfig: config?.toolCallConfig,
            chatSettings: config?.chatSettings,
        };

        // 对 API Key 进行脱敏处理
        const maskedConfig = maskConfigApiKeys(configData);

        res.json({
            success: true,
            data: maskedConfig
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
            const incomingOpenaiKey = updates.knowledgeRagConfig.openaiApiKey;
            // 如果传入的 API Key 是脱敏的（包含 *），保留原值
            if (incomingOpenaiKey && incomingOpenaiKey.includes('*')) {
                updates.knowledgeRagConfig.openaiApiKey = config.knowledgeRagConfig.openaiApiKey;
            }
            config.knowledgeRagConfig = {
                ...config.knowledgeRagConfig,
                ...updates.knowledgeRagConfig
            };
        }

        // 更新模型配置
        if (updates.useModelContext && config) {
            config.useModelContext = updates.useModelContext;
        }

        // 更新上下文压缩策略配置
        if (updates.contextCompactStrategyConfig && config) {
            config.contextCompactStrategyConfig = {
                ...config.contextCompactStrategyConfig,
                ...updates.contextCompactStrategyConfig
            };
        }

        // 更新工具调用配置
        if (updates.toolCallConfig && config) {
            config.toolCallConfig = {
                ...config.toolCallConfig,
                ...updates.toolCallConfig
            };
        }

        // 更新聊天设置配置
        if (updates.chatSettings && config) {
            config.chatSettings = {
                ...config.chatSettings,
                ...updates.chatSettings
            };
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
                version: config?.version,
                contextCompactStrategyConfig: config?.contextCompactStrategyConfig,
                toolCallConfig: config?.toolCallConfig,
                chatSettings: config?.chatSettings,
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
