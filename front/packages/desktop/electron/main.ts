import { app, BrowserWindow, ipcMain, protocol, net, globalShortcut } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url';
import { spawn, ChildProcess } from 'child_process';
import { transport } from './transports/mainTransport';
import { windowServices } from './services/windowManagerService';
import { windowController } from './controllers/windowController';
import { systemController } from './controllers/systemController';
import { live2dController } from './controllers/live2dController';
import { configService } from './services/configService';

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Go 后端服务进程
let gatewayProcess: ChildProcess | null = null;

/**
 * 启动 Go 后端服务
 * 仅在生产环境中启动，开发环境不启动
 */
function startGatewayService() {
  // 开发环境不启动后端服务
  if (process.env.VITE_DEV_SERVER_URL) {
    console.log('[Gateway] 开发环境，跳过后端服务启动');
    return;
  }

  // 生产环境：启动 Go 后端服务
  const resourcesPath = process.resourcesPath;
  const gatewayFileName = process.platform === 'win32' ? 'power-claw-bot.exe' : 'power-claw-bot';
  const gatewayExePath = path.join(resourcesPath, 'gateway', gatewayFileName);

  console.log('[Gateway] 启动后端服务:', gatewayExePath);

  try {
    gatewayProcess = spawn(gatewayExePath, [], {
      cwd: path.join(resourcesPath, 'gateway'),
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    });

    if (gatewayProcess.stdout) {
      gatewayProcess.stdout.on('data', (data) => {
        process.stdout.write('[Gateway] ' + data.toString());
      });
    }

    if (gatewayProcess.stderr) {
      gatewayProcess.stderr.on('data', (data) => {
        process.stderr.write('[Gateway] ' + data.toString());
      });
    }

    gatewayProcess.on('exit', (code, signal) => {
      console.log(`[Gateway] 进程退出，code=${code}, signal=${signal}`);
      gatewayProcess = null;
    });

    gatewayProcess.on('error', (err) => {
      console.error('[Gateway] 启动失败:', err);
      gatewayProcess = null;
    });

    console.log('[Gateway] 后端服务启动成功');
  } catch (err) {
    console.error('[Gateway] 启动异常:', err);
  }
}

/**
 * 停止 Go 后端服务
 */
function stopGatewayService() {
  if (gatewayProcess && !gatewayProcess.killed) {
    console.log('[Gateway] 停止后端服务');
    try {
      gatewayProcess.kill();
    } catch (err) {
      console.error('[Gateway] 停止失败:', err);
    }
    gatewayProcess = null;
  }
}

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

  // 首先初始化 CSP 设置（必须在创建任何窗口之前）
  windowServices.initCSP();

  // 启动 Go 后端服务（仅生产环境）
  startGatewayService();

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
    app.quit();
  }
})

app.on('before-quit', () => {
  // 注销所有全局快捷键
  globalShortcut.unregisterAll();
  // 停止 Go 后端服务
  stopGatewayService();
  // 应用退出前保存配置
  configService.save();
})