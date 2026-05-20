import { BrowserWindow, session } from 'electron';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// ESM 模式下需要手动定义 __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 配置全局 CSP，允许自定义协议
function setupCSP() {
    const ses = session.defaultSession;
    ses.webRequest.onHeadersReceived((details, callback) => {
        callback({
            responseHeaders: {
                ...details.responseHeaders,
                'Content-Security-Policy': [
                    "default-src * 'self' 'unsafe-inline' 'unsafe-eval' data: blob: character:; " +
                    "connect-src 'self' http://localhost:* ws://localhost:* https: character: data: blob:; " +
                    "img-src 'self' data: blob: character: https:; " +
                    "media-src 'self' data: blob: character:; " +
                    "style-src 'self' 'unsafe-inline' https:; " +
                    "script-src 'self' 'unsafe-inline' 'unsafe-eval';"
                ]
            }
        });
    });
}


/**
 * 窗口服务
 */
class WindowService {
    /**
     * 窗口列表
     */
    private windows : Map<number, {
        title : string,
        window : BrowserWindow
    }> = new Map();
    /**
     * 主窗口
     */
    public mainWindow : BrowserWindow | null = null;

    /**
     * 主窗口 ID
     */
    private mainWindowId : number | null = null;

    /**
     * CSP 是否已初始化
     */
    private cspInitialized : boolean = false;

    /**
     * 设置主窗口 ID
     * @param id 主窗口 ID
     */
    public setMainWindowId(id: number) {
        this.mainWindowId = id;
    }

    /**
     * 获取主窗口 ID
     * @returns 主窗口 ID，不存在则返回 null
     */
    public getMainWindowId(): number | null {
        if (this.mainWindowId !== null) {
            // 检查窗口是否仍然存在
            const win = this.getWindow(this.mainWindowId);
            if (!win || win.isDestroyed()) {
                this.mainWindowId = null;
            }
        }
        return this.mainWindowId;
    }

    /**
     * 初始化 CSP 设置
     * 必须在创建任何窗口之前调用
     */
    public initCSP() {
        if (!this.cspInitialized) {
            setupCSP();
            this.cspInitialized = true;
        }
    }

    /**
     * 新建窗口
     * @param indexHtml 主页
     * @param title 标题
     * @param width 宽度
     * @param height 高度
     */
    public newWindow(indexHtml : string, title : string, width : number, height : number, args : {[key : string] : any} = {}, webPreferencesArgs : {[key : string] : any} = {})  : BrowserWindow {
        const win = new BrowserWindow({
            width, height,
            title : title,
            autoHideMenuBar: true,  // 自动隐藏菜单栏（按 Alt 可显示）
            webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                webSecurity: true,  // 启用 webSecurity 以提高安全性
                sandbox: false,  // 需要禁用 sandbox 以支持 preload 中的 node 模块
                preload : path.join(__dirname, 'preload', 'preload.js'),
                allowRunningInsecureContent: false,  // 禁止运行不安全内容
                ...webPreferencesArgs,
            },
            ...args,
        });
        this.windows.set(win.id, {
            title,
            window : win
        });
        // 服务地址
        // if(isDev()) {
        //     const loadUri = `http://localhost:9090${indexHtml}`
        //     win.loadURL(loadUri);    
        // } else {
        //     const { mainServer } = getConfig();
        //     // const loadUri = path.resolve(__dirname, indexHtml)
        //     const loadUri = mainServer.protocol + path.join(getBaseDir(), mainServer.indexPath) + indexHtml;
        //     win.loadURL(loadUri)
        // }

        // 加载本地开发服务器或打包后的 dist 文件
        if (process.env.VITE_DEV_SERVER_URL) {
            win.loadURL(indexHtml)
            // 开发环境打开开发者工具
            // win.webContents.openDevTools()
        } else {
            win.loadFile(indexHtml); // path.resolve(__dirname, '../dist/index.html'))
        }

        // 完全移除菜单栏
        win.setMenuBarVisibility(false);

        // 窗口关闭
        win.on('closed', () => {
            this.windows.delete(win.id);
        });
        win.on('ready-to-show', () => {
            win.webContents.executeJavaScript(`window.windowId = ${win.id};`);
        });

        return win;
    }

    /**
     * 获取窗口
     * @param id id
     */
    public getWindow(id : number) : BrowserWindow | undefined {
        if(this.windows.has(id)) {
            return this.windows.get(id)!.window;
        }
        if(this.mainWindow && this.mainWindow.id === id) {
            return this.mainWindow;
        }
        return undefined;
    }

    /**
     * 获取窗口列表
     * @returns 窗口列表
     */
    public getWindowList() : BrowserWindow[] {
        return Array.from(this.windows.values()).map(w => w.window);
    }

    /**
     * 关闭窗口
     * @param id 窗口id
     */
    public closeWindow(id : number) {
        const win = this.getWindow(id);
        if(win) {
            win.close();
            this.windows.delete(id);
        }
    }
    /**
     * 关闭所有窗口
     */
    public closeAllWindows() {
        this.windows.forEach((win, id) => {
            win.window.close();
        });
        this.windows.clear();
    }

    /**
     * 查询窗口根据内容
     * @param contents 窗口内容
     */
    public findWindowByWebContent(contents : Electron.WebContents) {
        for(const item of this.windows) {
            if(item[1].window.webContents.id === contents.id) return item[1].window;
        }
        if(this.mainWindow && this.mainWindow.webContents.id === contents.id) {
            return this.mainWindow;
        }
        return undefined;
    }

    /**
     * 查询窗口根据标题
     * @param title 标题
     */
    public findWindowByTitle(title : string) {
        for(const item of this.windows) {
            const id = item[0];
            const winInfo = item[1]
            if(winInfo.title === title || winInfo.window.title === title) {
                return winInfo.window;
            }
        }
        if(this.mainWindow && this.mainWindow.title === title) {
            return this.mainWindow;
        }
        return undefined;
    }
}

export const windowServices = new WindowService();
