let _config = {
    host: 'localhost',
    port: 3000,
    path: 'ws',
    reconnectDelay: 5000,
    healthCheckInterval: 10000
};
/**
 * 设置 WebSocket 配置
 * @param config 配置项（部分更新）
 */
export function setWebSocketConfig(config) {
    _config = { ..._config, ...config };
}
/**
 * 获取当前 WebSocket 配置
 */
export function getWebSocketConfig() {
    return _config;
}
