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
     * 获取角色列表
     * @returns 可用角色列表，modelFile 格式为 character://model_name/file.json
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
                // 使用 character:// 协议格式
                modelFile: modelFile ? `character://${folder}/${modelFile}` : '',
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
