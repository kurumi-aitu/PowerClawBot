# Electron CORS 问题解决方案

## 问题分析

Electron应用处理CORS的方式与普通浏览器不同，可能导致即使后端配置正确，前端仍然报CORS错误。

## 解决方案

### 方案1：清理Electron缓存（首选）

#### 1.1 通过代码清理缓存

在Electron主进程文件（通常是 `main.js` 或 `electron.js`）中添加：

```javascript
const { app, session } = require('electron')

app.whenReady().then(() => {
  // 清理所有缓存
  const ses = session.defaultSession
  
  // 清理HTTP缓存
  ses.clearCache().then(() => {
    console.log('Cache cleared')
  })
  
  // 清理Storage数据（localStorage, sessionStorage等）
  ses.clearStorageData({
    storages: ['appcache', 'cookies', 'localstorage', 'serviceworkers', 'cachestorage']
  }).then(() => {
    console.log('Storage data cleared')
  })
})
```

#### 1.2 手动删除缓存目录

Electron缓存位置（根据操作系统）：

**Windows:**
```
C:\Users\<YourUsername>\AppData\Roaming\<YourAppName>\
C:\Users\<YourUsername>\AppData\Roaming\<YourAppName>\Cache\
C:\Users\<YourUsername>\AppData\Roaming\<YourAppName>\GPUCache\
```

**删除步骤：**
```powershell
# 1. 关闭Electron应用
# 2. 删除缓存目录
Remove-Item -Recurse -Force "$env:APPDATA\<YourAppName>\Cache"
Remove-Item -Recurse -Force "$env:APPDATA\<YourAppName>\GPUCache"

# 3. 重新启动应用
```

**快速清理脚本：**
```powershell
# PowerShell脚本
$appName = "YourAppName"  # 替换为你的应用名称
$appDataPath = "$env:APPDATA\$appName"

if (Test-Path $appDataPath) {
    Write-Host "Clearing Electron cache for $appName..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force "$appDataPath\Cache" -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force "$appDataPath\GPUCache" -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force "$appDataPath\Code Cache" -ErrorAction SilentlyContinue
    Write-Host "Cache cleared!" -ForegroundColor Green
} else {
    Write-Host "App data path not found: $appDataPath" -ForegroundColor Red
}
```

### 方案2：修改Electron配置

#### 2.1 正确配置webPreferences（推荐）

```javascript
const mainWindow = new BrowserWindow({
  width: 1200,
  height: 800,
  webPreferences: {
    // ✅ 保持webSecurity开启
    webSecurity: true,
    
    // 允许跨域（开发环境）
    // 注意：生产环境应该依赖后端正确的CORS配置
    nodeIntegration: false,
    contextIsolation: true,
    
    // 禁用缓存（开发环境）
    cache: false
  }
})

// 开发环境：禁用缓存
if (process.env.NODE_ENV === 'development') {
  mainWindow.webContents.session.clearCache()
}
```

#### 2.2 在开发环境中禁用缓存

```javascript
// 主进程
const { app } = require('electron')

app.commandLine.appendSwitch('disable-http-cache')
app.commandLine.appendSwitch('disk-cache-size', '0')
```

### 方案3：使用Electron的代理功能

如果CORS问题持续存在，可以配置Electron作为代理：

```javascript
const { session } = require('electron')

app.whenReady().then(() => {
  // 配置代理规则
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    // 添加或修改请求头
    details.requestHeaders['Origin'] = 'http://localhost:3000'
    callback({ requestHeaders: details.requestHeaders })
  })

  // 修改响应头（添加CORS头）
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (details.responseHeaders) {
      details.responseHeaders['Access-Control-Allow-Origin'] = ['http://localhost:5173']
      details.responseHeaders['Access-Control-Allow-Credentials'] = ['true']
    }
    callback({ responseHeaders: details.responseHeaders })
  })
})
```

### 方案4：开发环境快捷方式

在 `package.json` 中添加清理缓存的命令：

```json
{
  "scripts": {
    "start": "electron .",
    "start:clean": "electron . --clear-cache",
    "clean": "rimraf $APPDATA/<YourAppName>/Cache && rimraf $APPDATA/<YourAppName>/GPUCache"
  }
}
```

## 完整的故障排查流程

### 步骤1：验证后端CORS配置

```powershell
# 运行CORS测试脚本
.\scripts\windows\test-cors.ps1

# 应该看到所有测试通过
# [OK] Server is running
# [OK] OPTIONS request success
# [OK] CORS header exists
# [OK] GET request success
```

### 步骤2：清理Electron缓存

```powershell
# 方式1：关闭应用后，手动删除缓存目录
# C:\Users\<YourUsername>\AppData\Roaming\<YourAppName>\Cache

# 方式2：在应用中按 Ctrl+Shift+Delete
# 然后选择"缓存的图像和文件"
```

### 步骤3：使用Electron DevTools

1. 在Electron应用中按 `F12` 打开开发者工具
2. 在 Network 标签页中：
   - ✅ 勾选 "Disable cache"
   - 🔄 刷新页面 (F5)
3. 检查请求：
   - 查看Request Headers是否有 `Origin: http://localhost:5173`
   - 查看Response Headers是否有 `Access-Control-Allow-Origin`

### 步骤4：检查Electron配置

查看你的Electron主进程文件，确认：

```javascript
// ❌ 不要这样做
webPreferences: {
  webSecurity: false  // 这会导致其他安全问题
}

// ✅ 应该这样做
webPreferences: {
  webSecurity: true,  // 保持安全检查
  cache: false        // 开发环境禁用缓存
}
```

## 常见问题

### Q1: 为什么curl测试通过，但Electron还是报CORS错误？

**原因：** Electron的缓存可能保存了之前失败的响应。

**解决：**
1. 清理缓存
2. 重启Electron应用
3. 在DevTools中禁用缓存

### Q2: 生产环境如何处理CORS？

**推荐方案：**
- ✅ 后端配置正确的CORS头（已完成）
- ✅ Electron保持 `webSecurity: true`
- ❌ 不要在生产环境禁用webSecurity

### Q3: 开发环境可以临时禁用CORS吗？

可以，但不推荐。更好的做法是：

```javascript
if (process.env.NODE_ENV === 'development') {
  // 开发环境：添加CORS处理
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    details.responseHeaders['Access-Control-Allow-Origin'] = ['*']
    callback({ responseHeaders: details.responseHeaders })
  })
}
```

## 推荐配置（完整示例）

```javascript
// main.js 或 electron.js
const { app, BrowserWindow, session } = require('electron')
const isDev = process.env.NODE_ENV === 'development'

app.whenReady().then(async () => {
  // 开发环境：清理缓存
  if (isDev) {
    await session.defaultSession.clearCache()
    await session.defaultSession.clearStorageData()
    console.log('Cache cleared (development mode)')
  }

  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      webSecurity: true,
      nodeIntegration: false,
      contextIsolation: true,
      cache: !isDev  // 开发环境禁用缓存
    }
  })

  // 开发环境：打开DevTools
  if (isDev) {
    mainWindow.webContents.openDevTools()
  }

  // 加载URL
  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile('dist/index.html')
  }
})

// 开发环境：禁用HTTP缓存
if (isDev) {
  app.commandLine.appendSwitch('disable-http-cache')
}
```

## 快速测试命令

```powershell
# 1. 启动后端
cd F:\workspace\go\power-claw-bot_go\gateway
go run .

# 2. 测试CORS
.\scripts\windows\test-cors.ps1

# 3. 清理Electron缓存并启动前端
# (在前端项目目录)
npm run clean  # 如果配置了清理命令
npm run dev
```

## 总结

Electron CORS问题的解决优先级：

1. ✅ **首先确认后端CORS配置正确**（使用test-cors.ps1测试）
2. 🧹 **清理Electron缓存**（最常见原因）
3. ⚙️ **检查Electron webPreferences配置**
4. 🔧 **开发环境使用代理或中间件**

**不推荐：**
- ❌ 禁用 `webSecurity`（安全风险）
- ❌ 使用CORS Chrome插件（在Electron中不起作用）
