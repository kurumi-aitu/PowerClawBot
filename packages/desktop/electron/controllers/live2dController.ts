import { RequestAttribute, BaseController } from '@xyxandwxx/transport';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Live2D 控制器
 * 处理 Live2D 子窗口的所有请求
 */
class Live2dController extends BaseController {
    static controllerName: string = 'live2d';

    constructor() {
        super(Live2dController.controllerName);
    }

    /**
     * 获取模型文件的本地文件系统路径
     * @param modelPath 模型相对路径，如 '/character/mao_pro.model3.json'
     * @returns 使用自定义 app-local:// 协议的模型文件路径
     */
    @RequestAttribute(Live2dController.controllerName, 'getModelPath')
    public getModelPath(modelPath: string): string {
        // 去掉开头的 '/'
        const relativePath = modelPath.startsWith('/') ? modelPath.slice(1) : modelPath;

        // 控制器代码被打包到 dist-electron/main.cjs，__dirname 为 dist-electron/
        // 开发模式：public 目录在 packages/desktop/public/
        // 生产模式：public 目录被复制到 packages/desktop/dist/
        let absolutePath: string;
        if (process.env.VITE_DEV_SERVER_URL) {
            absolutePath = path.resolve(__dirname, '../public', relativePath);
        } else {
            absolutePath = path.resolve(__dirname, '../dist', relativePath);
        }

        if (!fs.existsSync(absolutePath)) {
            console.error(`[Live2D] 模型文件不存在: ${absolutePath}`);
            throw new Error(`模型文件不存在: ${absolutePath}`);
        }

        // 转换为自定义协议的 URL
        // 不进行 URL 编码，保持路径结构以便相对路径解析
        // Windows 路径需要特殊处理：将反斜杠转换为正斜杠
        const normalizedPath = absolutePath.replace(/\\/g, '/');
        const appLocalUrl = `app-local://${normalizedPath}`;

        console.log(`[Live2D] 模型路径: ${absolutePath} -> ${appLocalUrl}`);
        return appLocalUrl;
    }

    /**
     * 获取角色列表
     * @returns 可用角色列表
     */
    @RequestAttribute(Live2dController.controllerName, 'getCharacterList')
    public getCharacterList(): { id: string; name: string; modelFile: string }[] {
        let charactersDir: string;
        if (process.env.VITE_DEV_SERVER_URL) {
            charactersDir = path.resolve(__dirname, '../public/character');
        } else {
            charactersDir = path.resolve(__dirname, '../dist/character');
        }

        if (!fs.existsSync(charactersDir)) {
            return [];
        }

        const folders = fs.readdirSync(charactersDir).filter(file => {
            return fs.statSync(path.join(charactersDir, file)).isDirectory();
        });

        return folders.map(folder => {
            const folderPath = path.join(charactersDir, folder);
            // 查找 model3.json 文件
            const modelFile = this.findModel3File(folderPath);
            return {
                id: folder,
                name: folder,
                modelFile: modelFile ? `/character/${folder}/${modelFile}` : '',
            };
        }).filter(c => c.modelFile);
    }

    /**
     * 递归查找 model3.json 文件
     */
    private findModel3File(dir: string): string | null {
        const files = fs.readdirSync(dir);
        for (const file of files) {
            const filePath = path.join(dir, file);
            const stat = fs.statSync(filePath);
            if (stat.isDirectory()) {
                const result = this.findModel3File(filePath);
                if (result) return result;
            } else if (file.includes('model3.json')) {
                return path.relative(dir, filePath).replace(/\\/g, '/');
            }
        }
        return null;
    }
}

export const live2dController = new Live2dController();
