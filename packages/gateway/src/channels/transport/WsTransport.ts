import { ITransport, TransportMiddler } from "@xyxandwxx/transport";

/**
 * WebSocket 传输通道
 */
export class WebTransportServer extends ITransport {

    /**
     * WebSocket 连接
     */
    private ws : WebSocket;

    /**
     * 关闭事件
     * 当param transport 传输通道实例
     */
    public onCloseEvent? : (transport: WebTransportServer) => void;

    /**
     * 构造函数
     */
    constructor(name : string, ws : WebSocket) {
        super(name);
        this.ws = ws;
        this.showLog = false;
        this.ws.onclose = () => {
            this.onCloseEvent?.(this);
        };
    }

    /**
     * 创建 TransportMiddler
     */
    protected async createMiddler(): Promise<TransportMiddler> {
        const thaz = this;
        const transport : TransportMiddler = {
            postMessage: function (data: string): void {
                thaz.ws.send(data); 
            },
            addListener: function (event: (data: string) => void): void {
                thaz.ws.onmessage = (msg) => {
                    event(msg.data);
                };
            },
            removeListener: function (event: (data: string) => void): void {
                thaz.ws.onmessage = null;
            }
        };
        return transport; 
    }

    protected onDisposed(): Promise<void> {
        this.ws.close();
        return Promise.resolve();
    }

    /**
     * 关闭连接
     */
    public close(code?: number, reason?: string) {
        this.ws.close(code, reason);
    }
}