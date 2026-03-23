
export interface RuntimeInfo {
    /**
     * 代理ID
     */
    agentId?: string;
    /**
     * 主机名
     */
    host: string;
    /**
     * 操作系统
     */
    os: string;
    /**
     * 架构
     */
    arch: string;
    /**
     * Node.js版本
     */
    node: string;
    /**
     * 模型
     */
    model: string;
    /**
     * 默认模型
     */
    defaultModel: string;
    /**
     * 命令行工具
     */
    shell: string;
    /**
     * 通道
     */
    channel: string;
}

