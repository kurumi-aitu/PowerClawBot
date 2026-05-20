# CORS 问题完整故障排查指南

## 📋 问题现象

前端Electron应用报错：
```
Access to XMLHttpRequest at 'http://localhost:3000/api/agents' from origin 'http://localhost:5173' 
has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

## 🔍 根本原因

对于Electron应用，常见的CORS问题原因：

1. ✅ **后端CORS配置不正确** - 但你的已经正确配置
2. 🔴 **Electron缓存了失败的响应** - 最可能的原因
3. 🔴 **Electron webPreferences配置问题**
4. 🔴 **开发服务器URL不匹配**

## 🛠️ 解决方案（按优先级）

### 步骤1：验证后端CORS配置

首先确认后端配置是正确的：

```powershell
# 运行CORS测试脚本
cd F:\workspace\go\power-claw-bot_go
.\scripts\windows\test-cors.ps1
```

**预期结果：** 所有测试应该显示 `[OK]`

✅ 如果测试通过，说明后端配置正确，问题出在前端
❌ 如果测试失败，需要先修复后端配置

---

### 步骤2：清理Electron缓存（最重要）

Electron会缓存HTTP响应，包括失败的CORS请求。清理缓存可以解决90%的问题。

#### 方法A：使用自动化脚本（推荐）

```powershell
# 运行清理脚本
.\scripts\windows\clear-electron-cache.ps1

# 或者双击运行
# scripts\windows\clear-electron-cache.bat
```

脚本会：
1. 自动搜索Electron应用
2. 显示找到的应用列表
3. 清理选中应用的所有缓存
4. 显示释放的空间大小

#### 方法B：手动清理

1. **关闭Electron应用**

2. **找到缓存目录：**
   ```
   C:\Users\<你的用户名>\AppData\Roaming\<应用名>\Cache
   C:\Users\<你的用户名>\AppData\Roaming\<应用名>\GPUCache
   C:\Users\<你的用户名>\AppData\Roaming\<应用名>\Code Cache
   ```

3. **删除缓存目录：**
   ```powershell
   # 替换 <AppName> 为你的应用名称
   Remove-Item -Recurse -Force "$env:APPDATA\<AppName>\Cache"
   Remove-Item -Recurse -Force "$env:APPDATA\<AppName>\GPUCache"
   Remove-Item -Recurse -Force "$env:APPDATA\<AppName>\Code Cache"
   ```

4. **重新启动应用**

#### 方法C：在应用内清理

如果你的Electron应用有DevTools：

1. 按 `F12` 打开开发者工具
2. 在 **Application** 标签页中：
   - 清除 Storage
   - 清除 Cache
3. 在 **Network** 标签页中：
   - 勾选 "Disable cache"
4. 刷新页面 (`Ctrl+R` 或 `F5`)

---

### 步骤3：检查DevTools网络请求

在Electron应用中按 `F12` 打开DevTools：

#### 检查Request Headers：
```
Origin: http://localhost:5173
```
✅ 应该有这个头

#### 检查Response Headers：
```
Access-Control-Allow-Origin: http://localhost:5173
Access-Control-Allow-Credentials: true
```
✅ 应该有这些头

❌ 如果没有这些头，检查：
- Gateway服务是否正在运行？
- 端口是否正确（3000）？
- 是否是最新编译的版本？

---

### 步骤4：确认Gateway服务使用最新代码

```powershell
# 1. 停止旧的Gateway进程
taskkill /F /IM gateway.exe
taskkill /F /IM __debug_bin.exe

# 2. 重新编译
cd F:\workspace\go\power-claw-bot_go\gateway
go clean -cache
go build -o gateway.exe .

# 3. 运行最新版本
.\gateway.exe

# 或者在VS Code中
# 停止debug (Shift+F5) 然后重新启动 (F5)
```

---

### 步骤5：检查Electron配置（如需要）

如果你能访问Electron的主进程代码，检查 `webPreferences`：

#### ✅ 推荐配置：

```javascript
const mainWindow = new BrowserWindow({
  webPreferences: {
    webSecurity: true,           // 保持安全检查
    nodeIntegration: false,
    contextIsolation: true,
    cache: false                 // 开发环境禁用缓存
  }
})
```

#### ❌ 避免这样配置：

```javascript
webPreferences: {
  webSecurity: false  // 不要禁用！会带来安全问题
}
```

#### 🔧 开发环境可以添加：

```javascript
// 在主进程启动时
const { app, session } = require('electron')

app.whenReady().then(async () => {
  // 清理缓存
  await session.defaultSession.clearCache()
  await session.defaultSession.clearStorageData()
  
  // 创建窗口...
})

// 禁用HTTP缓存（命令行）
app.commandLine.appendSwitch('disable-http-cache')
```

---

## 📊 完整测试流程

### 测试1：验证后端

```powershell
# 启动Gateway
cd F:\workspace\go\power-claw-bot_go\gateway
go run .

# 新开终端，运行测试
cd F:\workspace\go\power-claw-bot_go
.\scripts\windows\test-cors.ps1
```

**预期：** 所有4个测试显示 `[OK]`

---

### 测试2：清理并重启前端

```powershell
# 1. 关闭Electron应用

# 2. 清理缓存
.\scripts\windows\clear-electron-cache.ps1

# 3. 重启Electron应用
# (在你的前端项目目录)
npm run dev  # 或其他启动命令
```

---

### 测试3：使用DevTools验证

1. 在Electron应用中按 `F12`
2. 切换到 **Network** 标签
3. 勾选 "Disable cache"
4. 刷新页面
5. 查看 `/api/agents` 请求：
   - Status应该是 `200 OK`
   - Response Headers应该包含CORS头

---

## 🎯 快速修复清单

如果你遇到CORS错误，按以下顺序尝试：

- [ ] 1. 确认Gateway服务正在运行
- [ ] 2. 运行 `test-cors.ps1` 验证后端配置
- [ ] 3. 关闭Electron应用
- [ ] 4. 运行 `clear-electron-cache.ps1` 清理缓存
- [ ] 5. 重启Electron应用
- [ ] 6. 在DevTools中禁用缓存
- [ ] 7. 刷新页面测试

**90%的问题在步骤4清理缓存后就能解决！**

---

## 💡 为什么Electron缓存这么重要？

Electron（基于Chromium）会缓存HTTP响应：

1. **首次请求失败** → Electron缓存了失败响应（包括CORS错误）
2. **修复后端配置** → 后端现在返回正确的CORS头
3. **再次请求** → Electron使用缓存，不发送新请求 ❌
4. **清理缓存** → 强制Electron发送新请求 ✅

这就是为什么curl测试通过，但Electron还报错的原因！

---

## 🚫 常见误区

### 误区1：禁用webSecurity

```javascript
// ❌ 不要这样做
webPreferences: {
  webSecurity: false
}
```

**问题：**
- 带来严重安全风险
- 生产环境不能使用
- 不是正确的解决方案

**正确做法：** 修复后端CORS配置，清理缓存

---

### 误区2：使用CORS浏览器插件

CORS插件在Electron中**不起作用**，因为Electron不是浏览器。

---

### 误区3：只在浏览器中测试

curl或浏览器测试通过 ≠ Electron测试通过

原因：缓存机制不同

---

## 📞 仍然无法解决？

如果按照以上步骤仍然有问题，检查：

### 检查点1：端口和URL

确认前端请求的URL是：
```
http://localhost:3000/api/agents  ✅
```

不是：
```
http://127.0.0.1:3000/api/agents  ❌ (虽然功能相同，但CORS会认为是不同源)
```

### 检查点2：Gateway监听地址

在 `gateway/server.go` 中确认：
```go
addr := fmt.Sprintf("0.0.0.0:%d", port)  // 监听所有接口
```

### 检查点3：防火墙

确认防火墙没有阻止本地连接：
```powershell
# 测试端口是否开放
Test-NetConnection -ComputerName localhost -Port 3000
```

### 检查点4：查看Gateway日志

Gateway应该记录了请求日志，查看是否收到了来自前端的请求。

---

## 📚 相关文档

- [Electron CORS修复指南](./ELECTRON_CORS_FIX.md)
- [CORS测试脚本使用](../scripts/windows/CORS-TEST-GUIDE.md)
- [清理Electron缓存脚本](../scripts/windows/clear-electron-cache.ps1)

---

## ✅ 成功标志

当CORS问题完全解决后，你应该看到：

1. ✅ `test-cors.ps1` 所有测试通过
2. ✅ Electron应用成功加载数据
3. ✅ DevTools Network标签显示200状态
4. ✅ Response Headers包含正确的CORS头
5. ✅ 控制台没有CORS错误

恭喜！🎉
