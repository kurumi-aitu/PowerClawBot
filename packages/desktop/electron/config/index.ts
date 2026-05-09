import path from "path";
import os from "os";

/**
 * 获取用户主目录
 * @returns 用户主目录
 */
function getHomeDir() : string {
    const platform = process.platform;
    if (platform === 'win32') {
        return path.join(os.homedir(), 'AppData', 'Roaming', '.power-claw-bot');
    } else if (platform === 'darwin') {
        return path.join(os.homedir(), 'Library', 'Application Support', '.power-claw-bot');
    } else {
        return path.join(os.homedir(), '.power-claw-bot');
    }
}

/**
 * 模型智能配置项
 */
export interface ModelAgentConfig {
    /**
     * 用户名称
     */
    userName : string;

    /**
     * live2d 模型名称
     */
    modelName: string;

    /**
     * 智能体或组的名称
     */
    agentName: string;

    /**
     * 是否为组
     */
    isGroup: boolean;
}

// 所有配置和静态数据保存目录
export const configDir = path.join(getHomeDir(), 'desktop');


/**
 * Live2D 窗口配置
 */
export interface Live2DWindowConfig {
    /**
     * 缩放比例 (0.1 = 10%, 1.0 = 100%)
     */
    scale: number;

    /**
     * 模型在窗口中的偏移量 X（相对于窗口中心）
     */
    modelOffsetX: number;

    /**
     * 模型在窗口中的偏移量 Y（相对于窗口中心）
     */
    modelOffsetY: number;
}

/**
 * 桌面配置项
 */
export interface DesktopConfig {
    /**
     * 模型智能配置项
     */
    modelAgentConfig: ModelAgentConfig[];

    /**
     * Live2D 窗口配置
     */
    live2dWindowConfig: Live2DWindowConfig;
}

/**
 * 默认的 Live2D 窗口配置
 */
export const defaultLive2DWindowConfig: Live2DWindowConfig = {
    scale: 1.0,
    modelOffsetX: 0,   // 模型在窗口中的水平偏移
    modelOffsetY: 0,   // 模型在窗口中的垂直偏移
};


