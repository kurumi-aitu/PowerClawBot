const localUrl = new URL(window.location.href);
const SERVER_CONFIG = {
    HOST: import.meta.env.VITE_WS_HOST || window.location.hostname,
    PORT: import.meta.env.DEV
        ? parseInt(import.meta.env.VITE_WS_PORT || '3000')
        : parseInt(localUrl.port || '3000'),
    PATH: import.meta.env.VITE_WS_PATH || 'ws',
    RECONNECT_DELAY: 5000,
    HEALTH_CHECK_INTERVAL: 10000
} as const;

export { SERVER_CONFIG };