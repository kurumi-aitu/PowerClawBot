import { ToolCallContext } from "@/datastructs/index.js";
import { IAgent } from "./IAgent.js";
import { ITools } from "./ITools.js";
import { IToolsLibrary } from "./IToolsLibrary.js";

export enum MCPTransportType {
    /**
     * 标准输入输出
     */
    STDIO = 'stdio',
    /**
     * HTTP 传输
     */
    HTTP = 'http',
    /**
     * SSE 传输
     */
    SSE = 'sse',
    /**
     * WebSocket 传输
     */
    WEBSOCKET = 'websocket',
    /**
     * 可流 HTTP 传输
     */
    STREAMABLE_HTTP = 'streamable_http',
}

export interface MCPClientConfig {
    /**
     * 依赖的python 或者 node 的版本
     */
    version?: string;
    /**
     * 依赖项 是否依赖 python 或 node
     */
    dependency?: 'python' | 'node';
    /**
     * 传输类型
     */
    transportType: MCPTransportType;
    /**
     * 命令
     */
    command?: string;
    /**
     * 命令参数
     */
    args?: string[];
    /**
     * URL
     */
    url?: string;
    /**
     * 请求头
     */
    headers?: Record<string, string>;
    /**
     * 超时时间
     */
    timeout?: number;
    /**
     * 是否使用 shell
     */
    shell?: boolean;
    
    /**
     * 客户端名称
     */
    name: string;

    /**
     * 客户端描述
     */
    describe: string;

    /**
     * 环境变量
     */
    env?: Record<string, string>;
}

