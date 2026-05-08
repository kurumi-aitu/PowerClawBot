import { RequestAttribute, BaseController } from '@xyxandwxx/transport';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { configService } from '../services/configService';
import { ModelAgentConfig } from '../config/index';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Live2D 控制器
 * 处理 Live2D 角色相关请求
 */
class Live2dController extends BaseController {
    static controllerName: string = 'live2d';

    constructor() {
        super(Live2dController.controllerName);
    }

    /**
     * 获取可用角色列表
     * @returns 角色列表，modelFile 格式为 character://model_name/file.json
     */
    @RequestAttribute(Live2dController.controllerName, 'getCharacterList')
    public getCharacterList(): { id: string; name: string; modelFile: string }[] {
        const charactersDir = process.env.VITE_DEV_SERVER_URL
            ? path.resolve(__dirname, '../public/character')
            : path.resolve(__dirname, '../dist/character');

        if (!fs.existsSync(charactersDir)) {
            return [];
        }

        const folders = fs.readdirSync(charactersDir)
            .filter(file => fs.statSync(path.join(charactersDir, file)).isDirectory());

        return folders
            .map(folder => {
                const modelFile = this.findModel3File(path.join(charactersDir, folder));
                return {
                    id: folder,
                    name: folder,
                    modelFile: modelFile ? `character://${folder}/${modelFile}` : '',
                };
            })
            .filter(c => c.modelFile);
    }

    /**
     * 递归查找 model3.json 文件
     */
    private findModel3File(dir: string): string | null {
        const files = fs.readdirSync(dir);
        for (const file of files) {
            const filePath = path.join(dir, file);
            if (fs.statSync(filePath).isDirectory()) {
                const result = this.findModel3File(filePath);
                if (result) return result;
            } else if (file.includes('model3.json')) {
                return path.relative(dir, filePath).replace(/\\/g, '/');
            }
        }
        return null;
    }

    /**
     * 获取用户的模型智能体配置
     * @param userName 用户名
     */
    @RequestAttribute(Live2dController.controllerName, 'getUserModelConfigs')
    public getUserModelConfigs(userName: string): ModelAgentConfig[] {
        return configService.getUserModelConfigs(userName);
    }

    /**
     * 获取模型绑定配置
     * @param userName 用户名
     * @param modelName 模型名称
     */
    @RequestAttribute(Live2dController.controllerName, 'getModelAgentConfig')
    public getModelAgentConfig(userName: string, modelName: string): ModelAgentConfig | undefined {
        return configService.getModelAgentConfig(userName, modelName);
    }

    /**
     * 设置模型智能体绑定
     * @param userName 用户名
     * @param modelName 模型名称
     * @param agentName 智能体或组的名称
     * @param isGroup 是否为组
     */
    @RequestAttribute(Live2dController.controllerName, 'setModelAgentConfig')
    public setModelAgentConfig(
        userName: string,
        modelName: string,
        agentName: string,
        isGroup: boolean
    ): void {
        configService.setModelAgentConfig(userName, modelName, agentName, isGroup);
    }

    /**
     * 删除模型智能体绑定
     * @param userName 用户名
     * @param modelName 模型名称
     */
    @RequestAttribute(Live2dController.controllerName, 'deleteModelAgentConfig')
    public deleteModelAgentConfig(userName: string, modelName: string): void {
        configService.deleteModelAgentConfig(userName, modelName);
    }

    /**
     * 获取所有模型配置
     */
    @RequestAttribute(Live2dController.controllerName, 'getAllModelAgentConfigs')
    public getAllModelAgentConfigs(): ModelAgentConfig[] {
        return configService.getAllModelAgentConfigs();
    }
}

export const live2dController = new Live2dController();

