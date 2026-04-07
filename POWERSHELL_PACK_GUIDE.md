# PowerShell 打包脚本使用指南

## 📦 可用脚本

### 1. pack.ps1 - 基础版本

**特点**：
- ✅ 简单易用
- ✅ 自动清理旧包
- ✅ 彩色输出
- ✅ 错误处理

**使用方式**：
```powershell
.\pack.ps1
```

**流程**：
1. 清理旧的 publish 目录
2. 执行打包脚本
3. 显示结果

---

### 2. pack-advanced.ps1 - 高级版本

**特点**：
- ✅ 支持多种选项
- ✅ 可选清理依赖
- ✅ 可跳过构建
- ✅ 可自动压缩
- ✅ 显示打包大小和耗时

**使用方式**：

#### 基本打包
```powershell
.\pack-advanced.ps1
```

#### 清理后重新打包（推荐用于发布）
```powershell
.\pack-advanced.ps1 -Clean
```

#### 跳过构建步骤
```powershell
# 适用于已经执行过 pnpm build:deploy 的情况
.\pack-advanced.ps1 -SkipBuild
```

#### 打包并压缩为 ZIP
```powershell
.\pack-advanced.ps1 -Compress
```

#### 组合使用
```powershell
# 完全重新构建并压缩
.\pack-advanced.ps1 -Clean -Compress

# 跳过构建但压缩
.\pack-advanced.ps1 -SkipBuild -Compress
```

#### 查看帮助
```powershell
.\pack-advanced.ps1 -Help
```

---

## 🔧 执行策略问题

如果遇到以下错误：
```
无法加载文件，因为在此系统上禁止运行脚本
```

**解决方法**：

### 方法 1: 临时绕过（推荐）
```powershell
PowerShell -ExecutionPolicy Bypass -File .\pack.ps1
```

### 方法 2: 修改执行策略（需要管理员权限）
```powershell
# 以管理员身份运行 PowerShell
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser

# 然后正常运行脚本
.\pack.ps1
```

### 方法 3: 仅为当前会话修改
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\pack.ps1
```

---

## 📊 输出示例

### pack.ps1 输出
```
========================================
  Power Claw Bot 打包工具
========================================

[1/2] 清理旧的 publish 目录...
     完成!

[2/2] 执行打包...
[Gateway] Loading tools, agents, skills...
✓ 前端文件复制完成
✓ 后端文件复制完成
✓ 打包完成！

========================================
  打包成功!
========================================

📦 发布包位置: F:\workspace\nodejs\power-claw-bot\publish

后续步骤:
  1. 将 publish 目录上传到服务器
  2. 在服务器上运行: npm start 或 npm run pm2:start
  3. 访问 http://服务器IP:3000

按任意键退出...
```

### pack-advanced.ps1 输出（带 -Compress）
```
========================================
  Power Claw Bot 高级打包工具
========================================

[1/3] 构建项目...
     完成!

[2/3] 清理旧的 publish 目录...
     完成!

[3/3] 执行打包...
✓ 打包完成！

[额外] 压缩为 ZIP 文件...
     完成! 文件: power-claw-bot-20260407-153045.zip (98.45MB)

========================================
  打包成功!
========================================

📦 发布包位置: F:\workspace\nodejs\power-claw-bot\publish
📊 打包大小: 372.15MB
📦 压缩文件: F:\workspace\nodejs\power-claw-bot\power-claw-bot-20260407-153045.zip
⏱️  总耗时: 45.3秒

后续步骤:
  1. 上传压缩文件到服务器: power-claw-bot-20260407-153045.zip
  2. 在服务器上解压并运行
  3. 访问 http://服务器IP:3000

按任意键退出...
```

---

## 🚀 推荐工作流

### 日常开发打包
```powershell
# 快速打包（假设已构建）
.\pack-advanced.ps1 -SkipBuild
```

### 版本发布打包
```powershell
# 完全重新构建并压缩
.\pack-advanced.ps1 -Clean -Compress
```

### 测试打包
```powershell
# 正常打包，检查输出
.\pack.ps1
```

---

## 🔍 故障排查

### 问题 1: 打包脚本找不到

**错误**：
```
node : 无法将"node"项识别为 cmdlet、函数、脚本文件或可运行程序的名称
```

**解决**：
确保 Node.js 已添加到 PATH 环境变量

### 问题 2: 权限问题

**错误**：
```
拒绝访问 publish 目录
```

**解决**：
1. 关闭所有占用 publish 目录的程序
2. 以管理员身份运行 PowerShell
3. 或使用 `pack-advanced.ps1 -Clean` 强制清理

### 问题 3: 打包失败

**排查步骤**：
1. 检查是否已运行 `pnpm install`
2. 尝试手动构建 `pnpm build:deploy`
3. 查看详细错误信息
4. 使用 `-Clean` 选项重新开始

---

## 💡 提示

1. **首次打包推荐**：使用 `pack-advanced.ps1 -Clean -Compress`
2. **日常开发**：使用 `pack.ps1` 足够
3. **网络较慢时**：使用 `-Compress` 可以显著减小上传体积
4. **调试打包问题**：查看 `scripts/pack-for-deploy.js` 的输出

---

## 📝 脚本对比

| 特性 | pack.ps1 | pack-advanced.ps1 |
|------|----------|-------------------|
| 基础打包 | ✅ | ✅ |
| 清理依赖 | ❌ | ✅ (-Clean) |
| 跳过构建 | ❌ | ✅ (-SkipBuild) |
| 自动压缩 | ❌ | ✅ (-Compress) |
| 显示大小 | ❌ | ✅ |
| 显示耗时 | ❌ | ✅ |
| 帮助信息 | ❌ | ✅ (-Help) |
| 适用场景 | 日常开发 | 版本发布 |

---

## 🎯 快速参考

```powershell
# 最常用的命令

# 1. 日常开发 - 快速打包
.\pack.ps1

# 2. 版本发布 - 完整打包
.\pack-advanced.ps1 -Clean -Compress

# 3. 调试问题 - 跳过构建
.\pack-advanced.ps1 -SkipBuild

# 4. 查看选项
.\pack-advanced.ps1 -Help
```
