import path from "path";
import { UseModelContext } from "./UseModelContext";
import fs from "fs";
import os from "os";
import { KnowledgeRagConfig } from "./KnowledgeRagConfig";
import { RuntimeInfo } from "./RuntimeInfo";
import { ContextCompactStrategyConfig, defaultContextCompactStrategyConfig } from "./ContextCompactStrategyConfig";
import { ToolCallConfig, defaultToolCallConfig } from "./ToolCallConfig";

export class PowerClawConfig {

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
    public version : string = '2026.03.31';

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
     * 保存配置文件
     */
    public async saveConfig() : Promise<void> {
        if(this.rootDir) {
            const configPath = path.join(this.rootDir, 'config.json');
            await fs.promises.writeFile(configPath, JSON.stringify(this, null, 2));
        }
    }
}
