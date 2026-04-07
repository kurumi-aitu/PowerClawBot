/**
 * PM2 配置文件
 * 使用方式：
 *   启动: pm2 start configs/pm2.config.cjs
 *   重启: pm2 restart power-claw-bot
 *   停止: pm2 stop power-claw-bot
 *   删除: pm2 delete power-claw-bot
 *   查看日志: pm2 logs power-claw-bot
 *   查看状态: pm2 status
 */

module.exports = {
  apps: [
    {
      name: 'power-claw-bot',
      script: './packages/gateway/dist/index.js',

      // 实例配置
      instances: 1, // 单实例模式，如需集群模式可设置为 'max' 或具体数字
      exec_mode: 'fork', // 'cluster' 或 'fork'

      // 自动重启配置
      autorestart: true,
      watch: false, // 生产环境建议关闭文件监听
      max_memory_restart: '1G', // 内存超过 1G 自动重启

      // 环境变量
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 3000,
      },

      // 日志配置
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_file: './logs/pm2-combined.log',
      merge_logs: true,

      // 进程配置
      min_uptime: '10s', // 最小运行时间，低于此时间认为启动失败
      max_restarts: 10, // 最大重启次数
      restart_delay: 4000, // 重启延迟（毫秒）

      // 优雅退出
      kill_timeout: 5000, // 强制杀死进程前的等待时间（毫秒）
      listen_timeout: 3000, // 应用启动超时时间（毫秒）
      shutdown_with_message: false,

      // 其他配置
      ignore_watch: ['node_modules', 'logs', 'dist'],
      time: true, // 在日志中添加时间戳
    },
  ],
};
