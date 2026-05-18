import path from "path";
import { defaultChatSettings, defaultContextCompactStrategyConfig, defaultToolCallConfig, getBuiltinModelInfos, IPowerClawConfig, resetModelInfos, staticModelInfos, TokensUsage, UseModelContext } from "@xyxandwxx/common";
import fs from "fs";
import os from "os";
import { KnowledgeRagConfig } from "@xyxandwxx/common";
import { RuntimeInfo } from "@xyxandwxx/common";
import { ContextCompactStrategyConfig } from "@xyxandwxx/common";
import { ToolCallConfig } from "@xyxandwxx/common";
import { ChatSettings } from "@xyxandwxx/common";

export class PowerClawConfig implements IPowerClawConfig {
    /**
     * 端口号
     */
    public port : number = 3000;

    /**
     * 主机地址
     */
    public host : string = '0.0.0.0';

    /**
     * 根目录
     */
    public rootDir : string;

    /**
     * 模型上下文
     */
    public useModelContext : UseModelContext[] = [];

    /**
     * 是否已加载配置
     */
    public isLoaded : boolean = false;

    /**
     * 系统运行时信息
     */
    public systemRuntimeInfo : RuntimeInfo;

    /**
     * 版本号
     */
    public version : string = '2026.04.11';

    /**
     * 知识检索配置
     */
    public knowledgeRagConfig : KnowledgeRagConfig = {
        embeddingMode: 'modelscope',
        modelName: 'damo/nlp_corom_sentence-embedding_chinese-base',
        openaiApiKey: '',
        topK: 5,
        confidenceThreshold: 0.05,
        chunkSize: 1000,
        chunkOverlap: 200
    };

    /**
     * 上下文压缩策略配置
     */
    public contextCompactStrategyConfig : ContextCompactStrategyConfig = defaultContextCompactStrategyConfig;

    /**
     * 工具调用配置
     */
    public toolCallConfig : ToolCallConfig = defaultToolCallConfig;

    /**
     * 聊天设置配置
     */
    public chatSettings : ChatSettings = defaultChatSettings;

    /**
     * 构造函数
     */
    constructor(configPath : string | undefined) {
        this.loadConfig(configPath);
        // @ts-ignore
        if(this.rootDir === undefined) {
            this.rootDir = this.getHomeDir();
        }
        fs.mkdirSync(this.rootDir, { recursive: true });
        if(!this.isLoaded) {
            configPath = path.join(this.rootDir, 'config.json');
            this.loadConfig(configPath);
        }

        // 加载自定义模型配置
        this.loadCustomModels();

        this.systemRuntimeInfo = {
            /**
             * 主机名
             */
            host: os.hostname(),
            /**
             * 平台
             */
            platform: os.platform(),
            /**
             * 架构
             */
            arch: os.arch(),
        };

        // 初始化上传目录
        if(this.knowledgeRagConfig.uploadDir === undefined) {
            this.knowledgeRagConfig.uploadDir = path.join(this.rootDir, 'knowledge', 'uploads');
        }

        // 如果配置未从文件加载，则保存一份默认配置
        if(!this.isLoaded) {
            const defaultConfigPath = path.join(this.rootDir, 'config.json');
            fs.writeFileSync(defaultConfigPath, JSON.stringify(this, null, 2), 'utf8');
            this.isLoaded = true;
        }
    }

    /**
     * 加载配置文件
     * @param configPath 配置文件路径
     */
    public loadConfig(configPath : string | undefined) {
        if(configPath && fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            this.rootDir = config.rootDir;
            this.useModelContext = config.useModelContext;
            if(config.knowledgeRagConfig) {
                this.knowledgeRagConfig = config.knowledgeRagConfig;
            }
            if(config.contextCompactStrategyConfig) {
                this.contextCompactStrategyConfig = {
                    ...defaultContextCompactStrategyConfig,
                    ...config.contextCompactStrategyConfig
                };
            }
            if(config.toolCallConfig) {
                this.toolCallConfig = {
                    ...defaultToolCallConfig,
                    ...config.toolCallConfig
                };
            }
            if(config.chatSettings) {
                this.chatSettings = {
                    ...defaultChatSettings,
                    ...config.chatSettings
                };
            }
            if(config.port) {
                this.port = config.port;
            }
            if(config.host) {
                this.host = config.host;
            }
            this.isLoaded = true;
        } else {
            this.rootDir = this.getHomeDir();
        }
    }

    /**
     * 获取用户主目录
     * @returns 用户主目录
     */
    private getHomeDir() : string {
        const platform = process.platform;
        if (platform === 'win32') {
            return path.join(os.homedir(), 'AppData', 'Roaming', '.power-claw-bot');
        } else if (platform === 'darwin') {
            return path.join(os.homedir(), 'Library', 'Application Support', '.power-claw-bot');
        } else {
            return path.join(os.homedir(), '.power-claw-bot');
        }
    }
    /**
     * 加载自定义模型配置
     */
    private loadCustomModels(): void {
        const customModelsPath = path.join(this.rootDir, 'staticModel.json');

        if (fs.existsSync(customModelsPath)) {
            try {
                const customModels = JSON.parse(fs.readFileSync(customModelsPath, 'utf8'));
                if (Array.isArray(customModels)) {
                    // 完全替换：清空现有模型，使用文件中的模型列表
                    resetModelInfos(customModels);
                }
            } catch (error) {
                // 读取失败，使用内置默认模型并写入文件
                resetModelInfos(getBuiltinModelInfos());
                this.saveCustomModels();
            }
        } else {
            // 文件不存在，使用内置默认模型并写入文件
            resetModelInfos(getBuiltinModelInfos());
            this.saveCustomModels();
        }
    }

    /**
     * 保存自定义模型配置
     */
    public saveCustomModels(): void {
        const customModelsPath = path.join(this.rootDir, 'staticModel.json');
        fs.writeFileSync(customModelsPath, JSON.stringify(staticModelInfos, null, 2), 'utf8');
    }

    /**
     * 保存配置文件
     */
    public async saveConfig() : Promise<void> {
        if(this.rootDir) {
            const configPath = path.join(this.rootDir, 'config.json');
            await fs.promises.writeFile(configPath, JSON.stringify(this, null, 2));
        }
    }

    /**
     * 追加模型的总用量
     * @param modelId 模型ID
     * @param tokenUsage Tokens用量
     */
    public appendModelTokenUsage(modelId: string, tokenUsage: TokensUsage): void {
        const model = this.useModelContext.find(m => m.id === modelId);
        if(model) {
            if(!model.tokenUsage) {
                model.tokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, cacheTokens: 0 };
            }
            model.tokenUsage.promptTokens += tokenUsage.promptTokens;
            model.tokenUsage.completionTokens += tokenUsage.completionTokens;
            model.tokenUsage.totalTokens += tokenUsage.totalTokens;
            model.tokenUsage.cacheTokens += tokenUsage.cacheTokens || 0;
        }
        this.saveCustomModels();
    }

    /**
     * 新增单个模型配置
     * @param modelCtx 模型上下文
     */
    public addModelContext(modelCtx: UseModelContext): void {
        const existingIndex = this.useModelContext.findIndex(m => m.id === modelCtx.id);
        if (existingIndex !== -1) {
            throw new Error(`模型配置 ${modelCtx.id} 已存在`);
        }
        this.useModelContext.push(modelCtx);
    }

    /**
     * 更新单个模型配置（不更新 APIKeys）
     * @param modelCtx 模型上下文（可以是部分字段）
     */
    public updateModelContextWithoutApiKeys(modelCtx: Partial<UseModelContext> & { id: string }): void {
        const existingIndex = this.useModelContext.findIndex(m => m.id === modelCtx.id);
        if (existingIndex === -1) {
            throw new Error(`模型配置 ${modelCtx.id} 不存在`);
        }
        // 保留原有的 APIKeys，只更新提供的字段
        const existing = this.useModelContext[existingIndex];
        const { apiKeys, ...updates } = modelCtx;
        this.useModelContext[existingIndex] = {
            ...existing,
            ...updates
        };
    }

    /**
     * 删除单个模型配置
     * @param modelId 模型ID
     */
    public removeModelContext(modelId: string): void {
        const existingIndex = this.useModelContext.findIndex(m => m.id === modelId);
        if (existingIndex === -1) {
            throw new Error(`模型配置 ${modelId} 不存在`);
        }
        this.useModelContext.splice(existingIndex, 1);
    }

    /**
     * 为指定模型添加 API Key
     * @param modelId 模型ID
     * @param apiKey API Key
     */
    public addApiKey(modelId: string, apiKey: string): void {
        const model = this.useModelContext.find(m => m.id === modelId);
        if (!model) {
            throw new Error(`模型 ${modelId} 不存在`);
        }
        if (model.apiKeys.includes(apiKey)) {
            throw new Error('API Key 已存在');
        }
        model.apiKeys.push(apiKey);
    }

    /**
     * 删除指定模型的 API Key
     * @param modelId 模型ID
     * @param apiKey API Key
     */
    public removeApiKey(modelId: string, apiKey: string): void {
        const model = this.useModelContext.find(m => m.id === modelId);
        if (!model) {
            throw new Error(`模型 ${modelId} 不存在`);
        }
        const keyIndex = model.apiKeys.indexOf(apiKey);
        if (keyIndex === -1) {
            throw new Error('未找到匹配的 API Key');
        }
        model.apiKeys.splice(keyIndex, 1);
    }
}
