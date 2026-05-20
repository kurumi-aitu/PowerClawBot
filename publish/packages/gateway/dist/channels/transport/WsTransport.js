import { ITransport } from "@xyxandwxx/transport";
/**
 * WebSocket 传输通道
 */
export class WebTransportServer extends ITransport {
    /**
     * WebSocket 连接
     */
    ws;
    /**
     * 关闭事件
     * 当param transport 传输通道实例
     */
    onCloseEvent;
    /**
     * 构造函数
     */
    constructor(name, ws) {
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
    async createMiddler() {
        const thaz = this;
        const transport = {
            postMessage: function (data) {
                thaz.ws.send(data);
            },
            addListener: function (event) {
                thaz.ws.onmessage = (msg) => {
                    event(msg.data);
                };
            },
            removeListener: function (event) {
                thaz.ws.onmessage = null;
            }
        };
        return transport;
    }
    onDisposed() {
        this.ws.close();
        return Promise.resolve();
    }
    /**
     * 关闭连接
     */
    close(code, reason) {
        this.ws.close(code, reason);
    }
}
