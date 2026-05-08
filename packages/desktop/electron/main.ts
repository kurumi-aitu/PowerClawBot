import { app } from 'electron';
// electron/main.ts
import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url';
import { transport } from './transports/mainTransport';
import { windowServices } from './services/windowManagerService';
import { windowController } from './controllers/windowController';
import { systemController } from './controllers/systemController';

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

app.whenReady().then(async () => {
  
  // 注册控制器
	transport.registerController(systemController);
	transport.registerController(windowController);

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