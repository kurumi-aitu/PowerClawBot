import { app } from 'electron';
// electron/main.ts
import { app, BrowserWindow, ipcMain, protocol, net } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url';
import { transport } from './transports/mainTransport';
import { windowServices } from './services/windowManagerService';
import { windowController } from './controllers/windowController';
import { systemController } from './controllers/systemController';
import { live2dController } from './controllers/live2dController';

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// 在 app ready 之前，需要将自定义协议注册为特权协议
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app-local',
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
  // 首先初始化 CSP 设置（必须在创建任何窗口之前）
  windowServices.initCSP();

  // 注册自定义协议来加载本地文件
  protocol.handle('app-local', (request) => {
    try {
      // 从 URL 中提取文件路径
      // URL 格式：app-local://C:/path/to/file 或 app-local:///C:/path/to/file
      let urlPath = request.url.replace('app-local://', '');

      console.log('[Protocol] 原始路径:', urlPath);
      // 解码 URL 编码的字符（如空格等）
      let filePath: string;
      try {
        filePath = decodeURIComponent(urlPath);
      } catch (e) {
        // 如果解码失败，使用原始路径
        console.warn('[Protocol] URL 解码失败，使用原始路径');
        filePath = urlPath;
      }

      // 移除开头多余的斜杠（如果有的话）
      // app-local:///C:/... -> C:/...
      if (filePath.startsWith('/') && filePath.charAt(2) === ':') {
        filePath = filePath.substring(1);
      }

      console.log('[Protocol] 请求加载文件:', request.url);
      console.log('[Protocol] 解析后路径:', filePath);

      // 使用 net.fetch 加载本地文件
      // Windows 路径需要格式：file:///C:/path/to/file
      const fileUrl = `file:///${filePath.replace(/\\/g, '/')}`;

      console.log('[Protocol] 转换为文件 URL:', fileUrl);

      return net.fetch(fileUrl);
    } catch (error) {
      console.error('[Protocol] 加载失败:', error);
      return new Response('File not found', {
        status: 404,
        statusText: 'Not Found'
      });
    }
  });

  // 注册控制器
	transport.registerController(systemController);
	transport.registerController(windowController);
	transport.registerController(live2dController);

	// 启动监听
	transport.start();  

  windowServices.newWindow(
    process.env.VITE_DEV_SERVER_URL ? process.env.VITE_DEV_SERVER_URL || '' : path.resolve(__dirname, '../dist/index.html'),
    'Power Claw Bot', 640, 480, {
      frame: false
    }
  );

  app.on('activate', () => {
    // if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})