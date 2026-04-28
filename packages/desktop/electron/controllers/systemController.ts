import { RequestAttribute, BaseController } from '@xyxandwxx/transport';
import { dialog } from 'electron';
import * as path from 'node:path';
import { shell, app as electronApp } from 'electron';
import { windowServices } from '../services/windowManagerService';
import fs from 'node:fs';

/**
 * 主要控制器
 */
class SystemController extends BaseController {
    /**
     * 控制器名称
     */
    static controllerName : string = 'system';

    constructor() {
        super(SystemController.controllerName);
    }

    /**
     * 打开文件夹选择框
     * @returns 选中的文件夹
     */
    @RequestAttribute(SystemController.controllerName, 'selectFolder')
    public async selectFolder() {
        const filePaths = dialog.showOpenDialogSync({
            properties: ['openDirectory', 'createDirectory']
        });
    
        if (!filePaths) {
            return ""
        }
    
        return filePaths[0];
    }

    /**
     * 打开目录
     */
    @RequestAttribute(SystemController.controllerName, 'openDirectory')
    public openDirectory(id: any): boolean {
        if (!id) {
            return false;
        }
        let dir = '';
        if (path.isAbsolute(id)) {
            dir = id;
        } else {
            dir = electronApp.getPath(id);
        }
        shell.openPath(dir);
        return true;
    }

    /**
     * 选择文件
     */
    @RequestAttribute(SystemController.controllerName, 'selectFile')
    public selectFile(): string[] {
        const filePaths = dialog.showOpenDialogSync({
            properties: ['openFile', 'multiSelections']
        });

        if (!filePaths) {
            return [];
        }

        return filePaths;
    }

    /**
     * 选择图片
     */
    @RequestAttribute(SystemController.controllerName, 'selectPic')
    selectPic(): string | null {
        const filePaths = dialog.showOpenDialogSync({
            title: 'select pic',
            properties: ['openFile'],
            filters: [
            { name: 'Images', extensions: ['jpg', 'png', 'gif'] },
            ]
        });
        if (!filePaths) {
            return null
        }
        
        try {
            const data = fs.readFileSync(filePaths[0]);
            const pic =  'data:image/jpeg;base64,' + data.toString('base64');
            return pic;
        } catch (err) {
            console.error(err);
            return null;
        }
    }   


    @RequestAttribute(SystemController.controllerName, 'createWindow')
    public createWindow(html : string, title : string, width?: number, height?: number) : number {
        const win = windowServices.newWindow(html, title, width || 640, height || 480);
        return win.id;
    }

    
    @RequestAttribute(SystemController.controllerName, 'closeWindow')
    public closeWindow(winId: number) {
        const win = windowServices.getWindow(winId);
        if(win) {
            win.close();
        } else {
            throw new Error(`Window with id ${winId} not found`);
        }
    }

    /**
     * 列出工作目录下的文件/目录
     * @param dirPath 目录绝对路径
     */
    @RequestAttribute(SystemController.controllerName, 'listWorkspaceFiles')
    public listWorkspaceFiles(dirPath: string): { name: string; isDirectory: boolean; size: number; mtime: number }[] {
        if (!dirPath || !fs.existsSync(dirPath)) {
            return [];
        }

        const entries = fs.readdirSync(dirPath, { withFileTypes: true });
        const files = entries.map(entry => {
            const entryPath = path.join(dirPath, entry.name);
            const stat = fs.statSync(entryPath);
            return {
                name: entry.name,
                isDirectory: entry.isDirectory(),
                size: stat.size,
                mtime: stat.mtime.getTime()
            };
        });

        // 目录在前，文件在后，各自按名称排序
        files.sort((a, b) => {
            if (a.isDirectory === b.isDirectory) {
                return a.name.localeCompare(b.name);
            }
            return a.isDirectory ? -1 : 1;
        });

        return files;
    }

    /**
     * 读取工作区文件内容
     * @param filePath 文件绝对路径
     * @returns 文件内容（文本返回字符串，二进制返回 base64）
     */
    @RequestAttribute(SystemController.controllerName, 'readWorkspaceFile')
    public readWorkspaceFile(filePath: string): { content: string; isBinary: boolean } {
        if (!filePath || !fs.existsSync(filePath)) {
            return { content: '', isBinary: false };
        }

        const stat = fs.statSync(filePath);
        if (stat.isDirectory()) {
            return { content: '', isBinary: false };
        }

        // 限制读取大小为 5MB
        const MAX_SIZE = 5 * 1024 * 1024;
        if (stat.size > MAX_SIZE) {
            return { content: '', isBinary: false };
        }

        // 通过扩展名判断是否为二进制文件
        const binaryExts = ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.svg', '.webp', '.ico',
            '.mp4', '.avi', '.mov', '.wmv', '.flv', '.mkv', '.webm',
            '.mp3', '.wav', '.flac', '.aac', '.ogg', '.m4a', '.wma',
            '.zip', '.rar', '.7z', '.tar', '.gz', '.bz2',
            '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
            '.exe', '.dll', '.so', '.dylib'];
        const ext = path.extname(filePath).toLowerCase();
        const isBinary = binaryExts.includes(ext);

        if (isBinary) {
            const data = fs.readFileSync(filePath);
            return { content: data.toString('base64'), isBinary: true };
        }

        const content = fs.readFileSync(filePath, 'utf-8');
        return { content, isBinary: false };
    }

    /**
     * 使用系统默认程序打开文件
     * @param filePath 文件绝对路径
     */
    @RequestAttribute(SystemController.controllerName, 'openFileWithSystem')
    public openFileWithSystem(filePath: string): boolean {
        if (!filePath || !fs.existsSync(filePath)) {
            return false;
        }
        shell.openPath(filePath);
        return true;
    }

}


export const systemController = new SystemController();

