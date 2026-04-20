// electron/main.ts
import { app, BrowserWindow, ipcMain } from 'electron'
import path from 'path'
import { fileURLToPath } from 'url';
import { transport } from './transports/mainTransport.js';
import { windowServices } from './services/windowManagerService.js';
import { windowController } from './controllers/windowController.js';
import { systemController } from './controllers/systemController.js';


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

app.whenReady().then(() => {
  // 注册控制器
	transport.registerController(systemController);
	transport.registerController(windowController);
  
	// 启动监听
	transport.start();  

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})