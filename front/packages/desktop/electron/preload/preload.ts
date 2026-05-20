import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import * as trans from '@xyxandwxx/transport';

class ClientWindowController extends trans.BaseController {
	/**
	 * 客户端
	 */
	static controllerName : string = 'client';
	/**
	 * 更新事件
	 */
	public onUpdateEvent : (data : any) => void = () => {};

	constructor() {
		super(ClientWindowController.controllerName);
	}

	@trans.RequestAttribute(ClientWindowController.controllerName, 'onUpdated')
	public async onUpdated(data : any) : Promise<void> {
		this.onUpdateEvent(data);
	}
}

const controller = new ClientWindowController();

/**
 * 客户端交流端
 */
class ClientTransport extends trans.ITransport {

  /**
   * 消息处理
   */
  private messageHandle : (event: IpcRendererEvent, ...args: any[]) => void = (ev, data) => { console.warn(`未经处理的消息处理...`) };

  constructor() {
    super('ClientProcess')
  }

  protected async createMiddler(): Promise<trans.TransportMiddler> {
    const thaz = this;
    const trans : trans.TransportMiddler = {
      postMessage: function (data: string): void {
        ipcRenderer.invoke('client-message', data);
      },
      addListener: function (event: (data: string) => void): void {
        thaz.messageHandle = (ev, data) => {
          event(data);
        };
        ipcRenderer.on('main-message', thaz.messageHandle);
      },
      removeListener: function (event: (data: string) => void): void {
        ipcRenderer.off('main-message', thaz.messageHandle);
      }
    }
    return trans;
  }


  protected async onDisposed(): Promise<void> {
    ipcRenderer.off('main-message', this.messageHandle);
  }

  /**
   * 显示所有的处理
   */
  public showAllHandles() {
    this.controllerMethods.forEach(c => {
      console.log(`[${this.transportName}] : ${c.path}`);
    });
  }
}

const globalTransport = new ClientTransport();
globalTransport.registerController(controller);
// 通信日志开关
globalTransport.showLog = false;
globalTransport.start();
const api = {  
    request : (method : string, args : any[] | Map<string, any>) => globalTransport.request(method, args),
    setTimeout : (timeout : number) => globalTransport.timeout = timeout,
    getTimeout : () => globalTransport.timeout,
    registerHandleMethod : (method : string, callback : Function) => {
        globalTransport.registerHandleMethod(method, callback);
    },
    registerHandle : (path : string, params : trans.ParamData[], listener : (...funcArgs : any[]) => void) => {
        globalTransport.registerHandleByFuncData({
            path : path,
            params : params,
            _this : undefined,
            method : (...args : any[]) => {
                listener(...args);
            }
        });
    },
    getWindowId : async () : Promise<number> => {
        return await globalTransport.request("window/selfWindowId", [])
    },
    // 更新事件
    onUpdated : (callback : (data : any) => void) => {
      controller.onUpdateEvent = callback;
    },
    showAllHandles : () => {
      globalTransport.showAllHandles();
    }
}

contextBridge.exposeInMainWorld("backgroundApi", api);