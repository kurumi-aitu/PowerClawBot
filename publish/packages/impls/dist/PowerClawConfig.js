import path from "path";
import { defaultChatSettings, defaultContextCompactStrategyConfig, defaultToolCallConfig, getBuiltinModelInfos, resetModelInfos, staticModelInfos } from "@xyxandwxx/common";
import fs from "fs";
import os from "os";
export class PowerClawConfig {
    /**
     * 端口号
     */
    port = 3000;
    /**
     * 主机地址
     */
    host = '0.0.0.0';
    /**
     * 根目录
     */
    rootDir;
    /**
     * 模型上下文
     */
    useModelContext = [];
    /**
     * 是否已加载配置
     */
    isLoaded = false;
    /**
     * 系统运行时信息
     */
    systemRuntimeInfo;
    /**
     * 版本号
     */
    version = '2026.04.11';
    /**
     * 知识检索配置
     */
    knowledgeRagConfig = {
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
    contextCompactStrategyConfig = defaultContextCompactStrategyConfig;
    /**
     * 工具调用配置
     */
    toolCallConfig = defaultToolCallConfig;
    /**
     * 聊天设置配置
     */
    chatSettings = defaultChatSettings;
    /**
     * 构造函数
     */
    constructor(configPath) {
        this.loadConfig(configPath);
        // @ts-ignore
        if (this.rootDir === undefined) {
            this.rootDir = this.getHomeDir();
        }
        fs.mkdirSync(this.rootDir, { recursive: true });
        if (!this.isLoaded) {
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
        if (this.knowledgeRagConfig.uploadDir === undefined) {
            this.knowledgeRagConfig.uploadDir = path.join(this.rootDir, 'knowledge', 'uploads');
        }
        // 如果配置未从文件加载，则保存一份默认配置
        if (!this.isLoaded) {
            const defaultConfigPath = path.join(this.rootDir, 'config.json');
            fs.writeFileSync(defaultConfigPath, JSON.stringify(this, null, 2), 'utf8');
            this.isLoaded = true;
        }
    }
    /**
     * 加载配置文件
     * @param configPath 配置文件路径
     */
    loadConfig(configPath) {
        if (configPath && fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            this.rootDir = config.rootDir;
            this.useModelContext = config.useModelContext;
            if (config.knowledgeRagConfig) {
                this.knowledgeRagConfig = config.knowledgeRagConfig;
            }
            if (config.contextCompactStrategyConfig) {
                this.contextCompactStrategyConfig = {
                    ...defaultContextCompactStrategyConfig,
                    ...config.contextCompactStrategyConfig
                };
            }
            if (config.toolCallConfig) {
                this.toolCallConfig = {
                    ...defaultToolCallConfig,
                    ...config.toolCallConfig
                };
            }
            if (config.chatSettings) {
                this.chatSettings = {
                    ...defaultChatSettings,
                    ...config.chatSettings
                };
            }
            if (config.port) {
                this.port = config.port;
            }
            if (config.host) {
                this.host = config.host;
            }
            this.isLoaded = true;
        }
        else {
            this.rootDir = this.getHomeDir();
        }
    }
    /**
     * 获取用户主目录
     * @returns 用户主目录
     */
    getHomeDir() {
        const platform = process.platform;
        if (platform === 'win32') {
            return path.join(os.homedir(), 'AppData', 'Roaming', '.power-claw-bot');
        }
        else if (platform === 'darwin') {
            return path.join(os.homedir(), 'Library', 'Application Support', '.power-claw-bot');
        }
        else {
            return path.join(os.homedir(), '.power-claw-bot');
        }
    }
    /**
     * 加载自定义模型配置
     */
    loadCustomModels() {
        const customModelsPath = path.join(this.rootDir, 'staticModel.json');
        if (fs.existsSync(customModelsPath)) {
            try {
                const customModels = JSON.parse(fs.readFileSync(customModelsPath, 'utf8'));
                if (Array.isArray(customModels)) {
                    // 完全替换：清空现有模型，使用文件中的模型列表
                    resetModelInfos(customModels);
                }
            }
            catch (error) {
                // 读取失败，使用内置默认模型并写入文件
                resetModelInfos(getBuiltinModelInfos());
                this.saveCustomModels();
            }
        }
        else {
            // 文件不存在，使用内置默认模型并写入文件
            resetModelInfos(getBuiltinModelInfos());
            this.saveCustomModels();
        }
    }
    /**
     * 保存自定义模型配置
     */
    saveCustomModels() {
        const customModelsPath = path.join(this.rootDir, 'staticModel.json');
        fs.writeFileSync(customModelsPath, JSON.stringify(staticModelInfos, null, 2), 'utf8');
    }
    /**
     * 保存配置文件
     */
    async saveConfig() {
        if (this.rootDir) {
            const configPath = path.join(this.rootDir, 'config.json');
            await fs.promises.writeFile(configPath, JSON.stringify(this, null, 2));
        }
    }
    /**
     * 追加模型的总用量
     * @param modelId 模型ID
     * @param tokenUsage Tokens用量
     */
    appendModelTokenUsage(modelId, tokenUsage) {
        const model = this.useModelContext.find(m => m.id === modelId);
        if (model) {
            if (!model.tokenUsage) {
                model.tokenUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0, cacheTokens: 0 };
            }
            model.tokenUsage.promptTokens += tokenUsage.promptTokens;
            model.tokenUsage.completionTokens += tokenUsage.completionTokens;
            model.tokenUsage.totalTokens += tokenUsage.totalTokens;
            model.tokenUsage.cacheTokens += tokenUsage.cacheTokens || 0;
        }
        this.saveCustomModels();
    }
}
