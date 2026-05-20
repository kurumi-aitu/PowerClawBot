import { extractParamNames, ParamData } from "@xyxandwxx/transport";
import { IMainWindow, IWindow } from "./IWindow";

// 后台窗口API接口
interface BackgroundWindowApi {
    request<T>(method : string, args : any[] | Map<string, any>) : Promise<T>;
    setTimeout(timeout : number) : void;
    getTimeout(): number;
    registerHandleMethod(method : string, callback : Function) : void;
    registerHandle(path : string, params : ParamData[], listener : (...funcArgs : any[]) => void) : void;
    onUpdated(callback : (data : any) => void) : void;
    getWindowId() : Promise<number>;
    showAllHandles() : void;
}

// @ts-ignore
const backgroundApi : BackgroundWindowApi = window.backgroundApi;

class LocalWindow implements IMainWindow {
    /**
     * id
     */
    public id : number;
    

    constructor(winId? : number) {
        if(!winId) {
            // @ts-ignore
            this.id = window.windowId;
        } else {
            this.id = winId;
        }
    }

    public async setContentSize(width: number, height: number): Promise<void> {
        await backgroundApi.request<void>('window/setContentSize', [this.id, width, height]);
    }

    public async newWindow(html : string, title : string, width: number, height: number, args? : {[key : string] : any}, webPreferencesArgs? : {[key : string] : any}) : Promise<IWindow> {
        const winId = await backgroundApi.request<number>('window/createWindow', [html, title, width, height, args || {}, webPreferencesArgs || {}]);
        return new LocalWindow(winId);
    }

    public async maximizeWindow(): Promise<void> {
        await backgroundApi.request<void>('window/maximizeWindow', [this.id]);
    }

    public async minimizeWindow(): Promise<void> {
        await backgroundApi.request<void>('window/minimizeWindow', [this.id]);
    }
    public async forceMaximizeWindow(): Promise<void> {
        await backgroundApi.request<void>('window/forceMaximizeWindow', [this.id]);
    }

    

    /**
     * 获取窗口标题
     * @returns 标题
     */
    public getTitle(): Promise<string> {
        return backgroundApi.request<string>('window/getWindowTitle', [this.id]);
    }

    /**
     * 窗口
     */
    public async getWindowList(): Promise<IWindow[]> {
        const ids = await backgroundApi.request<number[]>('window/getWindowList', []);
        return ids.map(id => new LocalWindow(id));
    }

    public async getWindowById(id: number): Promise<IWindow | undefined> {
        const exist : boolean = await backgroundApi.request<boolean>("window/isExistWindow", [id]);
        if(!exist) {
            return undefined;
        }
        return new LocalWindow(id);
    }

    public async getWindowByTitle(title: string): Promise<IWindow | undefined> {
        const id : number | undefined = await backgroundApi.request<number | undefined>("window/getWindowByTitle", [title]);
        if(id === undefined) {
            return undefined;
        }
        return new LocalWindow(id);
    }

    public registerMethod(methodName: string, func: Function): void {
        backgroundApi.registerHandle(methodName, extractParamNames(func), (...args) => {
            return func.apply(undefined, args);
        });
    }

    public getId(): number {
        return this.id;
    }

    public async isVisible(): Promise<boolean> {
        return await backgroundApi.request<boolean>('window/isVisible', [this.id]);
    }
    public async show(): Promise<void> {
        return await backgroundApi.request<void>('window/showWindow', [this.id]);
    }
    public async hide(): Promise<void> {
        return await backgroundApi.request<void>('window/hiddenWindow', [this.id]);
    }
    public async close(): Promise<void> {
        return await backgroundApi.request<void>('window/closeWindow', [this.id]);
    }
    public async setPosition(x: number, y: number): Promise<void> {
        return await backgroundApi.request<void>('window/setPosition', [this.id, x, y]);
    }
    public async setSize(width: number, height: number): Promise<void> {
        return await backgroundApi.request<void>('window/setSize', [this.id, width, height]);
    }
     public async setTitle(title: string): Promise<void> {
        return await backgroundApi.request<void>('window/setTitle', [this.id, title]);
    }
    public async execute<T>(methodName: string, data: any | undefined): Promise<T> {
        return await backgroundApi.request<T>("window/execute", [this.id, methodName, data]);
    }

    public async request<T>(methodName: string, data: any[] | Map<string, any>): Promise<T> {
        return await backgroundApi.request<T>(methodName, data);
    }

    public async requestToWindow<T>(windowId: number, methodName: string, data: any[] | Map<string, any>): Promise<T> {
        return await backgroundApi.request<T>('window/requestToWindow', [windowId, methodName, data]);
    }
}


let _currentWindow : IMainWindow | undefined = undefined;
/**
 * 获取当前的窗口对象
 * @returns 当前窗口对象
 */
export async function getCurrentWindow() : Promise<IMainWindow> {
    if(_currentWindow) {
        return _currentWindow;
    }
    _currentWindow = new LocalWindow(await backgroundApi.getWindowId());
    return _currentWindow;
}

export function isElectron() : boolean {
    return backgroundApi !== undefined;
}

