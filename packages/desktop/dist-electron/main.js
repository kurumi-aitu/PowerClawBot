import { BrowserWindow, app, ipcMain } from "electron";
import path from "path";
//#region electron/main.ts
function createWindow() {
	const win = new BrowserWindow({
		width: 1280,
		height: 768,
		minWidth: 1024,
		minHeight: 600,
		frame: false,
		titleBarStyle: "hidden",
		backgroundColor: "#09090b",
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			preload: path.join(__dirname, "preload.js")
		}
	});
	ipcMain.on("window-minimize", () => {
		win.minimize();
	});
	ipcMain.on("window-maximize", () => {
		if (win.isMaximized()) win.unmaximize();
		else win.maximize();
	});
	ipcMain.on("window-close", () => {
		win.close();
	});
	if (process.env.VITE_DEV_SERVER_URL) {
		win.loadURL(process.env.VITE_DEV_SERVER_URL);
		win.webContents.openDevTools();
	} else win.loadFile(path.resolve(__dirname, "../dist/index.html"));
}
app.whenReady().then(() => {
	createWindow();
	app.on("activate", () => {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});
app.on("window-all-closed", () => {
	if (process.platform !== "darwin") app.quit();
});
//#endregion
