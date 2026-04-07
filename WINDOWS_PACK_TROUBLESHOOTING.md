# Windows 打包常见问题解决方案

## 🐛 问题 1: 中文乱码

### 症状
```
鎵撳寘宸ュ叿  (应该是：打包工具)
娓呯悊  (应该是：清理)
```

### 原因
PowerShell 控制台编码不是 UTF-8

### 解决方案

✅ **已修复**：最新版本的 `pack.ps1` 和 `pack-advanced.ps1` 已自动处理编码问题。

如果仍有乱码，手动设置：
```powershell
# 在运行脚本前执行
chcp 65001
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
```

---

## 🐛 问题 2: 权限错误 (EPERM)

### 症状
```
Error: EPERM, Permission denied: publish
```

### 原因
1. publish 目录被其他进程占用（如资源管理器、编辑器、命令行）
2. 文件系统权限问题
3. 杀毒软件拦截

### 解决方案

#### 方案 A: 关闭占用进程（推荐）

1. **关闭所有可能占用的程序**：
   - 关闭所有打开 publish 目录的资源管理器窗口
   - 关闭 VS Code、WebStorm 等 IDE
   - 关闭所有指向该目录的命令行窗口

2. **使用任务管理器查找占用进程**：
   ```powershell
   # 查找占用文件的进程
   Get-Process | Where-Object {$_.Path -like "*publish*"}
   ```

3. **重新运行打包脚本**：
   ```powershell
   .\pack.ps1
   ```

#### 方案 B: 使用管理员权限

```powershell
# 右键点击 PowerShell
# 选择"以管理员身份运行"
# 然后执行
.\pack.ps1
```

#### 方案 C: 手动删除目录

```powershell
# 1. 先手动删除
Remove-Item -Path "publish" -Recurse -Force

# 2. 如果上面失败，使用文件管理器手动删除

# 3. 然后运行打包
.\pack.ps1
```

#### 方案 D: 重启资源管理器

```powershell
# 重启资源管理器进程
Stop-Process -Name explorer -Force
Start-Process explorer
```

#### 方案 E: 使用 Handle 工具（高级）

下载 Sysinternals Handle 工具：
```powershell
# 查找占用的进程
handle.exe publish

# 根据输出的 PID 关闭进程
Stop-Process -Id <PID>
```

---

## 🐛 问题 3: 脚本执行策略错误

### 症状
```
无法加载文件，因为在此系统上禁止运行脚本
```

### 解决方案

#### 方案 A: 临时绕过（推荐）
```powershell
PowerShell -ExecutionPolicy Bypass -File .\pack.ps1
```

#### 方案 B: 修改当前用户策略
```powershell
# 不需要管理员权限
Set-ExecutionPolicy RemoteSigned -Scope CurrentUser

# 然后正常运行
.\pack.ps1
```

#### 方案 C: 仅为当前会话修改
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\pack.ps1
```

---

## 🐛 问题 4: Node.js 未找到

### 症状
```
node : 无法将"node"项识别为 cmdlet
```

### 解决方案

1. **确认 Node.js 已安装**：
   ```powershell
   node --version
   ```

2. **如果未安装**，前往 https://nodejs.org/ 下载安装

3. **如果已安装但未识别**，添加到 PATH：
   - 打开"系统属性" → "环境变量"
   - 在"用户变量"或"系统变量"中找到 `Path`
   - 添加 Node.js 安装路径（如 `C:\Program Files\nodejs\`）
   - 重启 PowerShell

---

## 🐛 问题 5: pnpm 未找到

### 症状
```
pnpm : 无法将"pnpm"项识别为 cmdlet
```

### 解决方案

```powershell
# 安装 pnpm
npm install -g pnpm

# 验证安装
pnpm --version
```

---

## 🐛 问题 6: 打包过程中断

### 症状
打包进行到一半停止或超时

### 解决方案

#### 方案 A: 增加超时时间
编辑 `pack-for-deploy.js`，增加超时设置（如果有）

#### 方案 B: 清理后重新打包
```powershell
# 使用 Clean 选项
.\pack-advanced.ps1 -Clean
```

#### 方案 C: 分步执行
```powershell
# 1. 手动构建
pnpm build:deploy

# 2. 跳过构建，直接打包
.\pack-advanced.ps1 -SkipBuild
```

---

## 🐛 问题 7: 内存不足

### 症状
```
JavaScript heap out of memory
```

### 解决方案

```powershell
# 增加 Node.js 内存限制
$env:NODE_OPTIONS="--max-old-space-size=4096"

# 然后运行打包
.\pack.ps1
```

---

## 📋 完整排查清单

遇到打包问题时，按顺序检查：

- [ ] 1. 关闭所有占用 publish 目录的程序
- [ ] 2. 关闭资源管理器中的 publish 目录
- [ ] 3. 关闭 IDE（VS Code、WebStorm 等）
- [ ] 4. 手动删除 publish 目录
- [ ] 5. 以管理员身份运行 PowerShell
- [ ] 6. 检查杀毒软件是否拦截
- [ ] 7. 重启计算机（最后手段）

---

## 🎯 推荐工作流

### 日常开发
```powershell
# 1. 确保没有程序占用 publish 目录
# 2. 运行打包
.\pack.ps1

# 如果遇到权限问题
# 3. 手动删除 publish 目录
# 4. 重新运行
.\pack.ps1
```

### 版本发布
```powershell
# 1. 关闭所有可能占用的程序
# 2. 清理并打包
.\pack-advanced.ps1 -Clean -Compress

# 如果失败
# 3. 以管理员身份运行 PowerShell
# 4. 重新执行
.\pack-advanced.ps1 -Clean -Compress
```

---

## 🔧 预防措施

### 1. 避免在 IDE 中打开 publish 目录
- 不要在 VS Code 中打开 publish 目录
- 将 publish 添加到 `.gitignore`（已添加）

### 2. 使用专用终端
- 专门用一个 PowerShell 窗口运行打包
- 不要在该窗口中 cd 到 publish 目录

### 3. 定期清理
```powershell
# 定期手动清理
Remove-Item -Path "publish" -Recurse -Force -ErrorAction SilentlyContinue
```

### 4. 配置杀毒软件
- 将项目目录添加到杀毒软件白名单
- 特别是 publish 目录

---

## 💡 快速修复脚本

如果经常遇到权限问题，创建一个清理脚本：

```powershell
# clean-publish.ps1
Write-Host "强制清理 publish 目录..." -ForegroundColor Yellow

# 尝试多种方法删除
if (Test-Path "publish") {
    # 方法 1: PowerShell
    Remove-Item -Path "publish" -Recurse -Force -ErrorAction SilentlyContinue

    Start-Sleep -Seconds 1

    # 方法 2: cmd
    if (Test-Path "publish") {
        cmd /c "rmdir /s /q publish 2>nul"
    }

    Start-Sleep -Seconds 1

    # 方法 3: 逐个删除
    if (Test-Path "publish") {
        Get-ChildItem -Path "publish" -Recurse -Force | Remove-Item -Force -Recurse -ErrorAction SilentlyContinue
        Remove-Item -Path "publish" -Force -ErrorAction SilentlyContinue
    }
}

if (Test-Path "publish") {
    Write-Host "无法删除，请手动删除或以管理员身份运行" -ForegroundColor Red
    exit 1
} else {
    Write-Host "清理完成！" -ForegroundColor Green
}
```

使用方式：
```powershell
.\clean-publish.ps1
.\pack.ps1
```

---

## 📞 仍然无法解决？

1. **检查系统日志**：
   - 打开"事件查看器"
   - 查看"Windows 日志" → "系统"
   - 查找相关错误

2. **使用 WSL（Linux 子系统）**：
   ```bash
   # 在 WSL 中运行
   ./pack.sh
   ```

3. **使用 Docker**：
   ```powershell
   docker build -f configs/Dockerfile -t power-claw-bot .
   ```

4. **查看详细错误**：
   ```powershell
   # 启用详细日志
   $VerbosePreference = "Continue"
   .\pack.ps1
   ```
