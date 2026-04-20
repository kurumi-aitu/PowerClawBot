import { RequestAttribute, BaseController } from '@xyxandwxx/transport';
import { dialog } from 'electron';
import * as path from 'path';
import { shell, app as electronApp } from 'electron';
import { windowServices } from '../services/windowManagerService';
import * as nodeService from '../plugins/pluginLoader';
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
    public selectFile(): string | null {
        const filePaths = dialog.showOpenDialogSync({
            properties: ['openFile']
        });

        if (!filePaths) {
            return null
        }

        return filePaths[0];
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
        const win = windowServices.newWindow(html, title, width, height);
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

}


export const systemController = new SystemController();

