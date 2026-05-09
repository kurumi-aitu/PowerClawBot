import { RequestAttribute, BaseController } from '@xyxandwxx/transport';
import { windowServices } from '../services/windowManagerService';
import { transport } from '../transports/mainTransport';
/**
 * 主要控制器
 */
class WindowController extends BaseController {
    /**
     * 控制器名称
     */
    static controllerName : string = 'window';

    /**
     * 构造函数
     */
    constructor() {
        super(WindowController.controllerName);
    }

    /**
     * 创建窗口
     * @param html 窗口 html 内容
     * @param title 窗口标题
     * @param width 窗口宽度
     * @param height 窗口高度
     * @param args 窗口参数
     * @returns 窗口 id
     */
    @RequestAttribute(WindowController.controllerName, 'createWindow')
    public createWindow(html : string, title : string, width: number, height: number, args : {[key : string] : any}, webPreferencesArgs : {[key : string] : any}) : number {
        const win = windowServices.newWindow(html, title, width, height, args, webPreferencesArgs);
        return win.id;
    }

    /**
     * 显示窗口
     * @param windowName 窗口名称
     */
    @RequestAttribute(WindowController.controllerName, 'showWindow')
    public showWindow(winId: number) {
        const win = windowServices.getWindow(winId);
        if(win) {
            win.show();
        }
    }
    /**
     * 隐藏窗口
     * @param windowName 窗口名称
     */
    @RequestAttribute(WindowController.controllerName, 'hiddenWindow')
    public hiddenWindow(winId: number){
        var win = windowServices.getWindow(winId);
        if(win) {
            win.hide()
        }
    }

    /**
     * 关闭窗口
     * @param windowName 窗口名称
     */
    @RequestAttribute(WindowController.controllerName, 'closeWindow')
    public closeWindow(winId: number) {
        windowServices.closeWindow(winId);
    }

    /**
     * 最大化窗口
     * @param windowName 窗口名称
     */
    @RequestAttribute(WindowController.controllerName, 'maximizeWindow')
    public maximizeWindow(winId : number) {
        const win = windowServices.getWindow(winId);
        if(win) {
            win.maximize();
        }
    }

    /**
     * 最小化窗口
     * @param windowName 窗口名称
     */
    @RequestAttribute(WindowController.controllerName, 'minimizeWindow')
    public minimizeWindow(winId : number) {
        const win = windowServices.getWindow(winId);
        if(win) {
            win.minimize();
        }
    }
    
    /**
     * 强制最大化窗口
     * @param windowName 窗口名称
     */
    @RequestAttribute(WindowController.controllerName, 'forceMaximizeWindow')
    public forceMaximizeWindow(winId : number) {
        const win = windowServices.getWindow(winId);
        if(win) {
            win.maximize();
        }
    }

    /**
     * 设置窗口位置
     * @param point 坐标
     */
    @RequestAttribute(WindowController.controllerName, 'setPosition')
    public setPosition(winId : number,  x : number, y : number, anim ? : boolean){
        var win = windowServices.getWindow(winId);
        win!.setPosition(x, y, anim || true);
    }

    /**
     * 设置窗口大小
     * @param data 数据
     */
    @RequestAttribute(WindowController.controllerName, 'setSize')
    public setSize(winId : number,  width : number, height : number, anim ? : boolean){
        var win = windowServices.getWindow(winId);
        win!.setSize(width, height, anim || true)
    }

    /**
     * 设置窗口客户区大小
     * @param data 数据
     */
    @RequestAttribute(WindowController.controllerName, 'setContentSize')
    public setContentSize(winId : number,  width : number, height : number, anim ? : boolean){
        var win = windowServices.getWindow(winId);
        win!.setContentSize(width, height, anim || true)
    }

    /**
     * 设置窗口大小
     * @param data 数据
     */
    @RequestAttribute(WindowController.controllerName, 'setTitle')
    public setTitle(winId : number, title : string){
        const win = windowServices.getWindow(winId);
        win!.setTitle(title);
    }
    /**
     * 是否显示
     * @param winId 窗口id
     * @returns boolean 是否显示 
     */
    @RequestAttribute(WindowController.controllerName, 'isVisible')
    public isVisible(winId : number) : boolean {
        const win = windowServices.getWindow(winId);
        if(win) {
            return win.isVisible();
        }
        return false;
    }

    /**
     * 获取窗口列表
     */
    @RequestAttribute(WindowController.controllerName, 'getWindowList')
    public getWindowList() : number[] {
        return windowServices.getWindowList().map(w => w.id);
    }

    /**
     * 根据标题获取窗口id
     * @param title 窗口标题
     * @returns 窗口id
     */
    @RequestAttribute(WindowController.controllerName, 'getWindowByTitle')
    public getWindowByTitle(title : string) {
        const win = windowServices.findWindowByTitle(title);
        if(win) {
            return win.id;
        }
        return undefined;
    }

    /**
     * 获取窗口标题
     * @param winId 窗口id
     * @returns 窗口标题
     */
    @RequestAttribute(WindowController.controllerName, 'getWindowTitle')
    public getWindowTitle(winId : number) : string {
        const win = windowServices.getWindow(winId);
        if(win) {
            return win.getTitle();
        }
        throw new Error(`Window with id ${winId} not found`);
    }

    /**
     * 是否存在窗口
     * @param winId 窗口id
     * @returns boolean 是否存在窗口
     */
    @RequestAttribute(WindowController.controllerName, 'isExistWindow')
    public isExistWindow(winId : number) : boolean {
        const win = windowServices.getWindow(winId);
        return win !== undefined;
    }

    /**
     * 获取窗口位置和大小
     * @param winId 窗口id
     * @returns 窗口的bounds信息 {x, y, width, height}
     */
    @RequestAttribute(WindowController.controllerName, 'getBounds')
    public getBounds(winId : number) : { x: number; y: number; width: number; height: number } {
        const win = windowServices.getWindow(winId);
        if (!win) {
            throw new Error(`Window with id ${winId} not found`);
        }
        return win.getBounds();
    }

    /**
     * 执行窗口方法
     * @param winId 窗口id
     * @param methodName 方法名
     * @param data 参数
     * @returns 方法返回值
     */
    @RequestAttribute(WindowController.controllerName, 'execute')
    public async execute(winId : number, methodName : string , data : any[] | Map<string, any>) {
        const win = windowServices.getWindow(winId);
        if(!win) {
            throw new Error(`Window with id ${winId} not found`);
        }
        return await transport.requestWithParam(methodName, { winId: winId }, data);
    }

    /**
     * 关闭所有窗口
     * @param containsMain 是否包含主窗口
     */
    @RequestAttribute(WindowController.controllerName, 'closeAllWindows')
    public closeAllWindows() {
        windowServices.closeAllWindows();
    }

    /**
     * 设置窗口鼠标事件穿透
     * @param winId 窗口id
     * @param ignore 是否忽略鼠标事件
     */
    @RequestAttribute(WindowController.controllerName, 'setIgnoreMouseEvents')
    public setIgnoreMouseEvents(winId: number, ignore: boolean) {
        const win = windowServices.getWindow(winId);
        if (win) {
            win.setIgnoreMouseEvents(ignore, { forward: true });
        }
    }

    /**
     * 设置窗口是否置顶
     * @param winId 窗口id
     * @param alwaysOnTop 是否置顶
     */
    @RequestAttribute(WindowController.controllerName, 'setAlwaysOnTop')
    public setAlwaysOnTop(winId: number, alwaysOnTop: boolean) {
        const win = windowServices.getWindow(winId);
        if (win) {
            win.setAlwaysOnTop(alwaysOnTop);
        }
    }

    /**
     * 获取主窗口 ID
     * @returns 主窗口 ID，不存在则返回 null
     */
    @RequestAttribute(WindowController.controllerName, 'getMainWindowId')
    public getMainWindowId(): number | null {
        return windowServices.getMainWindowId();
    }

    /**
     * 请求指定窗口的控制器
     * @param windowId 窗口id
     * @param methodName 函数名称
     * @param data 参数数据
     * @returns 函数返回值
     */
    @RequestAttribute(WindowController.controllerName, 'requestToWindow')
    public async requestToWindow<T>(windowId: number, methodName: string, data: any[] | Map<string, any>): Promise<T> {
        const win = windowServices.getWindow(windowId);
        if(!win) {
            throw new Error(`窗口 ${windowId} 不存在`);
        }
        return await transport.requestWithParam(methodName, { winId: windowId }, data);
    }
}


export const windowController = new WindowController();

