import { ipcMain, IpcMainInvokeEvent } from 'electron';
import { ITransport, TransportMiddler } from '@xyxandwxx/transport';
import { windowServices } from '../services/windowManagerService';

/**
 * 创建成功的返回值
 * @param request 请求数据
 * @param result 结果
 */
function createSuccessResponse(request : any, result : any) : any {
    return {
        id : request.id,
        method : request.method,
        result,
        type : 'response'
    }
}

/**
 * 消息通信
 */
export class MainTransport extends ITransport {

    /**
     * 消息集合
     */
    private messages : Map<string, Electron.WebContents> = new Map<string, Electron.WebContents>();
    /**
     * 消息处理
     */
    private messageHandle : (event: IpcMainInvokeEvent, ...args: any[]) => void = (ev, data) => { console.warn(`未经处理的消息处理...`) };

    /**
     * 创建中间件
     */
    protected async createMiddler(): Promise<TransportMiddler> {
        const thaz = this;
        const trans : TransportMiddler =  {
            // 发送消息
            postMessage: function (data: string): void {
                const json = JSON.parse(data);
                const id = json.id;
                const sender = thaz.messages.get(id);
                if(sender) {
                    sender.send("main-message", data);
                    return;
                } 
                const winId : number = json.winId;
                if(winId) {
                    const win = windowServices.getWindow(winId);
                    if(win) {
                        win.webContents.send('main-message', data);
                        return;
                    }
                }
                throw new Error(`异常的消息 : ${data}`);
            },
            // 添加监听
            addListener: function (event: (data: string) => void): void {
                thaz.messageHandle = (ev, data : string) => {
                    const json = JSON.parse(data);
                    // 获取当前的窗口id
                    if(json.method == 'window/selfWindowId') {
                        const win = windowServices.findWindowByWebContent(ev.sender);
                        ev.sender.send('main-message', JSON.stringify(createSuccessResponse(json, win!.id)));
                    } else {
                        thaz.messages.set(json.id, ev.sender);
                        event(data);
                    }
                };
                ipcMain.handle('client-message', thaz.messageHandle);
            },
            // 删除监听
            removeListener: function (event: (data: string) => void): void {
                thaz.messageHandle = (ev, data) => { console.warn(`未经处理的消息处理...`) };
                ipcMain.handle('client-message', thaz.messageHandle);
            }
        };
        return trans;
    }

    /**
     * 释放
     */
    protected async onDisposed(): Promise<void> {
        ipcMain.removeHandler('client-message');
    }
}

// 主进程
const transport = new MainTransport('MainProcess');
// 通信日志开关
transport.showLog = false;
transport.start();
export { transport }
