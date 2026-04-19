import { contextBridge, ipcRenderer } from "electron";
//#region electron/preload.ts
contextBridge.exposeInMainWorld("electronAPI", {
	minimizeWindow: () => ipcRenderer.send("window-minimize"),
	maximizeWindow: () => ipcRenderer.send("window-maximize"),
	closeWindow: () => ipcRenderer.send("window-close"),
	platform: process.platform
});
//#endregion
