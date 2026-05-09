import { app } from 'electron';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { configDir, DesktopConfig, ModelAgentConfig, Live2DWindowConfig, defaultLive2DWindowConfig } from '../config/index';

/**
 * 配置服务
 * 管理桌面应用的全局配置
 */
class ConfigService {
    /**
     * 全局配置
     */
    private config: DesktopConfig | null = null;

    /**
     * 配置文件路径
     */
    private readonly configPath: string;

    constructor() {
        this.configPath = path.join(configDir, 'config.json');
    }

    /**
     * 初始化配置
     * 启动时调用，加载配置文件
     */
    public init(): void {
        // 确保配置目录存在
        if (!fs.existsSync(configDir)) {
            fs.mkdirSync(configDir, { recursive: true });
        }

        // 加载配置
        if (fs.existsSync(this.configPath)) {
            try {
                const content = fs.readFileSync(this.configPath, 'utf-8');
                this.config = JSON.parse(content);
                console.log('[ConfigService] 配置加载成功');
            } catch (err) {
                console.error('[ConfigService] 配置加载失败，使用默认配置:', err);
                this.config = this.getDefaultConfig();
                this.save();
            }
        } else {
            // 配置文件不存在，创建默认配置
            console.log('[ConfigService] 配置文件不存在，创建默认配置');
            this.config = this.getDefaultConfig();
            this.save();
        }
    }

    /**
     * 获取默认配置
     */
    private getDefaultConfig(): DesktopConfig {
        return {
            modelAgentConfig: [],
            live2dWindowConfig: { ...defaultLive2DWindowConfig }
        };
    }

    /**
     * 获取当前配置
     */
    public getConfig(): DesktopConfig {
        if (!this.config) {
            throw new Error('配置未初始化，请先调用 init()');
        }
        return this.config;
    }

    /**
     * 保存配置到文件
     */
    public save(): void {
        if (!this.config) {
            return;
        }

        try {
            fs.writeFileSync(
                this.configPath,
                JSON.stringify(this.config, null, 2),
                'utf-8'
            );
            console.log('[ConfigService] 配置保存成功');
        } catch (err) {
            console.error('[ConfigService] 配置保存失败:', err);
        }
    }

    /**
     * 获取模型绑定配置
     * @param userName 用户名
     * @param modelName 模型名称
     */
    public getModelAgentConfig(userName: string, modelName: string): ModelAgentConfig | undefined {
        if (!this.config) {
            return undefined;
        }
        return this.config.modelAgentConfig.find(
            c => c.userName === userName && c.modelName === modelName
        );
    }

    /**
     * 获取用户的所有模型配置
     * @param userName 用户名
     */
    public getUserModelConfigs(userName: string): ModelAgentConfig[] {
        if (!this.config) {
            return [];
        }
        return this.config.modelAgentConfig.filter(c => c.userName === userName);
    }

    /**
     * 设置模型绑定配置
     * @param userName 用户名
     * @param modelName 模型名称
     * @param agentName 智能体或组的名称
     * @param isGroup 是否为组
     */
    public setModelAgentConfig(
        userName: string,
        modelName: string,
        agentName: string,
        isGroup: boolean
    ): void {
        if (!this.config) {
            return;
        }

        // 查找是否已存在
        const index = this.config.modelAgentConfig.findIndex(
            c => c.userName === userName && c.modelName === modelName
        );

        const newConfig: ModelAgentConfig = {
            userName,
            modelName,
            agentName,
            isGroup
        };

        if (index >= 0) {
            // 更新现有配置
            this.config.modelAgentConfig[index] = newConfig;
        } else {
            // 添加新配置
            this.config.modelAgentConfig.push(newConfig);
        }

        this.save();
    }

    /**
     * 删除模型绑定配置
     * @param userName 用户名
     * @param modelName 模型名称
     */
    public deleteModelAgentConfig(userName: string, modelName: string): void {
        if (!this.config) {
            return;
        }

        this.config.modelAgentConfig = this.config.modelAgentConfig.filter(
            c => !(c.userName === userName && c.modelName === modelName)
        );

        this.save();
    }

    /**
     * 获取所有模型配置
     */
    public getAllModelAgentConfigs(): ModelAgentConfig[] {
        if (!this.config) {
            return [];
        }
        return this.config.modelAgentConfig;
    }

    /**
     * 获取 Live2D 窗口配置
     */
    public getLive2DWindowConfig(): Live2DWindowConfig {
        if (!this.config || !this.config.live2dWindowConfig) {
            return { ...defaultLive2DWindowConfig };
        }
        return this.config.live2dWindowConfig;
    }

    /**
     * 设置 Live2D 窗口配置
     * 仅更新缩放比例和窗口位置，保留基准窗口大小
     * @param config 窗口配置
     */
    public setLive2DWindowConfig(config: Live2DWindowConfig): void {
        if (!this.config) {
            return;
        }

        // 保留基准窗口大小，只更新 scale、windowX、windowY
        this.config.live2dWindowConfig = {
            ...this.config.live2dWindowConfig,
            scale: config.scale,
            windowX: config.windowX,
            windowY: config.windowY,
        };
        this.save();
    }
}

export const configService = new ConfigService();
