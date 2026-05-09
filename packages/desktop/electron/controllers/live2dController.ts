import { RequestAttribute, BaseController } from '@xyxandwxx/transport';
import { Tray, Menu, nativeImage, app, globalShortcut } from 'electron';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { configService } from '../services/configService';
import { ModelAgentConfig, Live2DWindowConfig, defaultLive2DWindowConfig } from '../config/index';
import { windowServices } from '../services/windowManagerService';
import { windowController } from './windowController';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Live2D 控制器
 * 处理 Live2D 角色相关请求
 */
class Live2dController extends BaseController {
    static controllerName: string = 'live2d';

    // 追踪当前打开的 Live2D 窗口 ID
    private currentLive2dWindowId: number | null = null;

    // 系统托盘
    private tray: Tray | null = null;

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

    /**
     * 检查是否已有 Live2D 窗口打开
     */
    @RequestAttribute(Live2dController.controllerName, 'hasOpenWindow')
    public hasOpenWindow(): boolean {
        if (this.currentLive2dWindowId === null) {
            return false;
        }

        // 检查窗口是否仍然存在
        const win = windowServices.getWindow(this.currentLive2dWindowId);
        if (!win || win.isDestroyed()) {
            this.currentLive2dWindowId = null;
            return false;
        }

        return true;
    }

    /**
     * 获取应用图标路径
     */
    private getIconPath(): string {
        // 开发环境和打包环境的图标路径
        if (process.env.VITE_DEV_SERVER_URL) {
            return path.resolve(__dirname, '../public/icon.png');
        }
        return path.resolve(__dirname, '../dist/icon.png');
    }

    /**
     * 创建系统托盘
     */
    private createTray(): void {
        // 如果已有托盘，先销毁
        if (this.tray) {
            this.tray.destroy();
            this.tray = null;
        }

        try {
            const iconPath = this.getIconPath();

            // 检查图标文件是否存在
            if (!fs.existsSync(iconPath)) {
                console.warn('[Live2dController] 托盘图标文件不存在:', iconPath);
                // 使用默认图标
                this.tray = new Tray(nativeImage.createEmpty());
            } else {
                this.tray = new Tray(iconPath);
            }

            // 设置托盘提示
            this.tray.setToolTip('PowerClawBot Live2D');

            // 更新托盘菜单
            this.updateTrayMenu();

            // 点击托盘图标显示窗口
            this.tray.on('click', () => {
                this.showLive2DWindow();
            });

            console.log('[Live2dController] 系统托盘已创建');
        } catch (err) {
            console.error('[Live2dController] 创建托盘失败:', err);
        }
    }

    /**
     * 更新托盘菜单
     */
    private updateTrayMenu(): void {
        if (!this.tray) return;

        const win = this.currentLive2dWindowId
            ? windowServices.getWindow(this.currentLive2dWindowId)
            : null;

        const isVisible = win && !win.isDestroyed() && win.isVisible();

        const contextMenu = Menu.buildFromTemplate([
            {
                label: '显示 Live2D',
                click: () => this.showLive2DWindow(),
                enabled: !isVisible
            },
            {
                label: '隐藏 Live2D',
                click: () => this.hideLive2DWindow(),
                enabled: !!isVisible
            },
            { type: 'separator' },
            {
                label: '关闭 Live2D',
                click: () => this.closeLive2DWindow()
            }
        ]);

        this.tray.setContextMenu(contextMenu);
    }

    /**
     * 显示 Live2D 窗口
     */
    private showLive2DWindow(): void {
        if (this.currentLive2dWindowId) {
            const win = windowServices.getWindow(this.currentLive2dWindowId);
            if (win && !win.isDestroyed()) {
                win.show();
                win.focus();
                this.updateTrayMenu();
            }
        }
    }

    /**
     * 隐藏 Live2D 窗口
     */
    private hideLive2DWindow(): void {
        if (this.currentLive2dWindowId) {
            const win = windowServices.getWindow(this.currentLive2dWindowId);
            if (win && !win.isDestroyed()) {
                win.hide();
                this.updateTrayMenu();
            }
        }
    }

    /**
     * 关闭 Live2D 窗口
     */
    private closeLive2DWindow(): void {
        if (this.currentLive2dWindowId) {
            const win = windowServices.getWindow(this.currentLive2dWindowId);
            if (win && !win.isDestroyed()) {
                win.close();
            }
        }
        // 销毁托盘
        if (this.tray) {
            this.tray.destroy();
            this.tray = null;
        }
    }

    /**
     * 注册 Live2D 窗口
     * @param windowId 窗口 ID
     */
    @RequestAttribute(Live2dController.controllerName, 'registerWindow')
    public registerWindow(windowId: number): { success: boolean; message?: string } {
        // 检查是否已有窗口打开
        if (this.hasOpenWindow()) {
            return {
                success: false,
                message: '已有 Live2D 窗口打开，请先关闭现有窗口'
            };
        }

        // 注册新窗口
        this.currentLive2dWindowId = windowId;

        // 创建系统托盘
        this.createTray();

        // 注册全局快捷键 Ctrl+Space
        this.registerShortcut();

        // 监听窗口关闭事件
        const win = windowServices.getWindow(windowId);
        if (win) {
            win.on('closed', () => {
                if (this.currentLive2dWindowId === windowId) {
                    this.currentLive2dWindowId = null;
                    // 销毁托盘
                    if (this.tray) {
                        this.tray.destroy();
                        this.tray = null;
                    }
                    // 注销快捷键
                    this.unregisterShortcut();
                    console.log('[Live2dController] Live2D 窗口已关闭');
                }
            });

            // 监听窗口显示/隐藏事件，更新托盘菜单
            win.on('show', () => this.updateTrayMenu());
            win.on('hide', () => this.updateTrayMenu());
        }

        return { success: true };
    }

    /**
     * 注销 Live2D 窗口
     * @param windowId 窗口 ID
     */
    @RequestAttribute(Live2dController.controllerName, 'unregisterWindow')
    public unregisterWindow(windowId: number): void {
        if (this.currentLive2dWindowId === windowId) {
            this.currentLive2dWindowId = null;
        }
    }

    /**
     * 获取当前打开的 Live2D 窗口 ID
     */
    @RequestAttribute(Live2dController.controllerName, 'getCurrentWindowId')
    public getCurrentWindowId(): number | null {
        if (this.hasOpenWindow()) {
            return this.currentLive2dWindowId;
        }
        return null;
    }

    /**
     * 保存 Live2D 窗口配置
     * @param config 窗口配置
     */
    @RequestAttribute(Live2dController.controllerName, 'saveWindowConfig')
    public saveWindowConfig(config: Live2DWindowConfig): void {
        try {
            configService.setLive2DWindowConfig(config);
            console.log('[Live2dController] 窗口配置已保存:', config);
        } catch (err) {
            console.error('[Live2dController] 保存窗口配置失败:', err);
        }
    }

    /**
     * 获取 Live2D 窗口配置
     * @returns 窗口配置
     */
    @RequestAttribute(Live2dController.controllerName, 'getWindowConfig')
    public getWindowConfig(): Live2DWindowConfig {
        try {
            const config = configService.getLive2DWindowConfig();
            return config || defaultLive2DWindowConfig;
        } catch (err) {
            console.error('[Live2dController] 获取窗口配置失败:', err);
            return defaultLive2DWindowConfig;
        }
    }

    // ==================== 快捷键与输入窗口管理 ====================

    /**
     * 注册 Ctrl+Space 全局快捷键
     */
    private registerShortcut(): void {
        // 先注销已有的快捷键
        this.unregisterShortcut();

        const registered = globalShortcut.register('Ctrl+Space', () => {
            // 检查 Live2D 窗口是否存在且可见
            if (!this.hasOpenWindow()) return;
            const live2dWin = windowServices.getWindow(this.currentLive2dWindowId!);
            if (!live2dWin || live2dWin.isDestroyed() || !live2dWin.isVisible()) return;

            // 通过 transport 调用前端注册的 showInputDialog 处理器
            windowController.requestToWindow(this.currentLive2dWindowId!, 'showInputDialog', []).catch(err => {
                console.error('[Live2dController] 通知显示输入对话框失败:', err);
            });
        });

        if (registered) {
            console.log('[Live2dController] Ctrl+Space 快捷键已注册');
        } else {
            console.error('[Live2dController] Ctrl+Space 快捷键注册失败');
        }
    }

    /**
     * 注销全局快捷键
     */
    private unregisterShortcut(): void {
        globalShortcut.unregister('Ctrl+Space');
        console.log('[Live2dController] Ctrl+Space 快捷键已注销');
    }

    /**
     * 处理来自输入窗口的消息
     * 查询模型绑定的智能体，转发给主窗口
     * @param content 消息内容
     * @param documents 附件列表
     */
    @RequestAttribute(Live2dController.controllerName, 'sendInputMessage')
    public sendInputMessage(content: string, documents: any[]): void {
        if (!content?.trim() && (!documents || documents.length === 0)) {
            return;
        }

        // 获取模型绑定的智能体配置
        const allConfigs = configService.getAllModelAgentConfigs();
        let agentName: string | null = null;

        if (allConfigs.length > 0) {
            // 使用第一个配置的智能体
            const config = allConfigs[0];
            agentName = config.agentName;
        }

        // 通过 transport 转发消息到主窗口的 forwardInputMessage 处理器
        const mainWindow = windowServices.findWindowByTitle('Power Claw Bot');
        if (mainWindow && !mainWindow.isDestroyed()) {
            windowController.requestToWindow(mainWindow.id, 'forwardInputMessage', [
                content?.trim() || '',
                documents || [],
                agentName || 'default',
            ]).then(() => {
                console.log('[Live2dController] 消息已转发到主窗口, agent:', agentName);
            }).catch(err => {
                console.error('[Live2dController] 转发消息失败:', err);
            });
        } else {
            console.warn('[Live2dController] 主窗口不可用，无法转发消息');
        }
    }

    /**
     * 获取输入窗口状态信息
     * 返回模型绑定的智能体信息供输入窗口显示
     */
    @RequestAttribute(Live2dController.controllerName, 'getInputWindowState')
    public getInputWindowState(): { agentName: string | null; isGroup: boolean } {
        const allConfigs = configService.getAllModelAgentConfigs();
        if (allConfigs.length > 0) {
            const config = allConfigs[0];
            return { agentName: config.agentName, isGroup: config.isGroup };
        }
        return { agentName: null, isGroup: false };
    }
}

export const live2dController = new Live2dController();

