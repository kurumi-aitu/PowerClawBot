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
  // 首先初始化 CSP 设置（必须在创建任何窗口之前）
  windowServices.initCSP();

  // 注册 character:// 协议来加载角色模型文件
  protocol.handle('character', (request) => {
    try {
      // 从 URL 中提取相对路径
      // URL 格式：character://model_name/path/to/file.json
      // 例如：character://mao/mao_pro.model3.json
      let relativePath = request.url.replace('character://', '');

      // 解码 URL 编码的字符（如空格等）
      try {
        relativePath = decodeURIComponent(relativePath);
      } catch (e) {
        console.warn('[Protocol] URL 解码失败，使用原始路径');
      }

      // 确定角色资源的基础目录
      // 开发模式：packages/desktop/public/character/
      // 生产模式：packages/desktop/dist/character/
      let characterBaseDir: string;
      if (process.env.VITE_DEV_SERVER_URL) {
        characterBaseDir = path.resolve(__dirname, '../public/character');
      } else {
        characterBaseDir = path.resolve(__dirname, '../dist/character');
      }

      // 拼接完整的文件路径
      const absolutePath = path.join(characterBaseDir, relativePath);

      // 标准化路径（将反斜杠转换为正斜杠）
      const normalizedPath = absolutePath.replace(/\\/g, '/');

      console.log('[Protocol] character:// 请求:', request.url);
      console.log('[Protocol] 相对路径:', relativePath);
      console.log('[Protocol] 绝对路径:', normalizedPath);

      // 使用 net.fetch 加载本地文件
      // Windows 路径需要格式：file:///C:/path/to/file
      const fileUrl = `file:///${normalizedPath}`;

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