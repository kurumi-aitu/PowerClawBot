# 打包快速参考

## 🚀 Windows 用户

### 基础打包
```powershell
.\pack.ps1
```

### 高级打包
```powershell
# 正常打包
.\pack-advanced.ps1

# 清理后重新打包（推荐发布时使用）
.\pack-advanced.ps1 -Clean

# 打包并压缩为 ZIP
.\pack-advanced.ps1 -Compress

# 完整流程（清理 + 压缩）
.\pack-advanced.ps1 -Clean -Compress

# 跳过构建（已构建过）
.\pack-advanced.ps1 -SkipBuild

# 查看帮助
.\pack-advanced.ps1 -Help
```

### 遇到权限错误？
```powershell
# 1. 先清理
.\clean-publish.ps1

# 2. 再打包
.\pack.ps1
```

### 遇到中文乱码？
✅ 已修复！使用最新版本 `pack.ps1`

---

## 🐧 Linux/Mac 用户

```bash
# 基础打包
./pack.sh

# 或使用 npm
pnpm pack
```

---

## 🔧 常见命令

```powershell
# 手动构建
pnpm build:deploy

# 启动服务（开发）
pnpm start

# 启动服务（PM2）
pnpm pm2:start
pnpm pm2:logs
pnpm pm2:restart
pnpm pm2:stop
```

---

## 📦 打包产物

打包后生成：
- `publish/` 目录（约 370MB）
- 或 `power-claw-bot-*.zip` 文件（约 100MB）

包含：
- ✅ 前端构建产物
- ✅ 后端构建产物
- ✅ 所有依赖
- ✅ PM2 配置
- ❌ 不含源码（安全）

---

## 🆘 出错了？

1. **中文乱码**: 已修复，使用最新版本
2. **权限错误**: 运行 `.\clean-publish.ps1`
3. **找不到 node**: 安装 Node.js 并添加到 PATH
4. **找不到 pnpm**: 运行 `npm install -g pnpm`

**详细文档**:
- `POWERSHELL_PACK_GUIDE.md` - 详细使用指南
- `WINDOWS_PACK_TROUBLESHOOTING.md` - 完整排查手册

---

## 📋 推荐工作流

### 日常开发
```powershell
.\pack.ps1
```

### 版本发布
```powershell
.\pack-advanced.ps1 -Clean -Compress
```

### 快速测试
```powershell
.\pack-advanced.ps1 -SkipBuild
```

---

## 🎯 下一步

打包完成后：

1. **本地测试**
   ```powershell
   cd publish
   npm start
   # 访问 http://localhost:3000
   ```

2. **上传服务器**
   ```bash
   # 如果打包为 ZIP
   scp power-claw-bot-*.zip user@server:/path/

   # 如果是目录
   rsync -avz publish/ user@server:/path/
   ```

3. **服务器部署**
   ```bash
   cd /path/to/publish
   npm start
   # 或
   npm run pm2:start
   ```

---

## 🔗 相关链接

- [完整部署指南](DEPLOYMENT.md)
- [PowerShell 使用指南](POWERSHELL_PACK_GUIDE.md)
- [故障排查手册](WINDOWS_PACK_TROUBLESHOOTING.md)
- [快速部署指南](QUICK_DEPLOY.md)
