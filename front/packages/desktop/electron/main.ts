import { app, BrowserWindow, ipcMain, protocol, net, globalShortcut } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url';
import { transport } from './transports/mainTransport';
import { windowServices } from './services/windowManagerService';
import { startServer, stopServer } from './server';
import { windowController } from './controllers/windowController';
import { systemController } from './controllers/systemController';
import { live2dController } from './controllers/live2dController';
import { configService } from './services/configService';

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 在 app ready 之前，需要将自定义协议注册为特权协议
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'character',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      bypassCSP: false
    }
  }
])

app.whenReady().then(async () => {
  // 初始化配置服务
  configService.init();

  // 启动 gateway 后台服务（开发环境会跳过）
  await startServer();

  // 首先初始化 CSP 设置（必须在创建任何窗口之前）
  windowServices.initCSP();

  // 注册 character:// 协议处理器
  protocol.handle('character', (request) => {
    try {
      let relativePath = request.url.replace('character://', '');

      // 解码 URL
      try {
        relativePath = decodeURIComponent(relativePath);
      } catch (e) {
        // 解码失败，使用原始路径
      }

      // 确定角色资源基础目录
      const characterBaseDir = process.env.VITE_DEV_SERVER_URL
        ? path.resolve(__dirname, '../public/character')
        : path.resolve(__dirname, '../dist/character');

      // 拼接完整路径并标准化
      const absolutePath = path.join(characterBaseDir, relativePath);
      const normalizedPath = absolutePath.replace(/\\/g, '/');

      // 转换为 file:// URL
      const fileUrl = `file:///${normalizedPath}`;

      return net.fetch(fileUrl);
    } catch (error) {
      console.error('[Protocol] 加载失败:', error);
      return new Response('File not found', { status: 404 });
    }
  });

  // 注册控制器
	transport.registerController(systemController);
	transport.registerController(windowController);
	transport.registerController(live2dController);

	// 启动监听
	transport.start();

  const mainWindow = windowServices.newWindow(
    process.env.VITE_DEV_SERVER_URL ? process.env.VITE_DEV_SERVER_URL || '' : path.resolve(__dirname, '../dist/index.html'),
    'Power Claw Bot', 640, 480, {
      frame: false
    }
  );
  // 保存主窗口 ID，供其他窗口直接请求
  windowServices.setMainWindowId(mainWindow.id);

  app.on('activate', () => {
    // if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // 应用退出前保存配置
    configService.save();
    stopServer();
    app.quit();
  }
})

app.on('before-quit', () => {
  // 注销所有全局快捷键
  globalShortcut.unregisterAll();
  // 停止 gateway 服务
  stopServer();
  // 应用退出前保存配置
  configService.save();
})