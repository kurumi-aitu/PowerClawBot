# 脚本目录

本目录包含项目的所有脚本文件，按平台分类。

## 目录结构

```
scripts/
├── windows/     # Windows平台脚本 (PowerShell)
├── linux/       # Linux平台脚本 (Bash)
└── mac/         # macOS平台脚本 (Bash)
```

## Windows脚本

### install.ps1
统一的依赖管理脚本，用于管理Go workspace中的所有模块。

**使用方法：**
```powershell
.\scripts\windows\install.ps1 [install|tidy|update|build|test]
```

**命令说明：**
- `install` - 同步workspace并整理所有模块依赖（默认）
- `tidy` - 在所有模块中运行 `go mod tidy`
- `update` - 更新所有依赖到最新版本
- `build` - 编译所有模块
- `test` - 运行所有模块的测试

**示例：**
```powershell
# 安装依赖
.\scripts\windows\install.ps1

# 更新依赖
.\scripts\windows\install.ps1 update

# 编译项目
.\scripts\windows\install.ps1 build
```

### test-cors.ps1
测试Gateway服务的CORS配置是否正常。

**使用方法：**
```powershell
# 方式1: 直接运行PowerShell脚本
.\scripts\windows\test-cors.ps1

# 方式2: 双击运行批处理文件（避免中文乱码）
# 直接双击 scripts\windows\test-cors.bat
```

**重要提示：** 
- 为避免中文乱码，请在PowerShell或Windows Terminal中运行
- 不要通过Git Bash运行Windows脚本
- 详见 [scripts/windows/README.md](./windows/README.md)

## Linux/Mac脚本

### install.sh
与Windows版本功能相同的Bash脚本。

**使用方法：**
```bash
# Linux
./scripts/linux/install.sh [install|tidy|update|build|test]

# macOS
./scripts/mac/install.sh [install|tidy|update|build|test]
```

### test-cors.sh
测试Gateway服务的CORS配置（Bash版本）。

**使用方法：**
```bash
# Linux
./scripts/linux/test-cors.sh

# macOS
./scripts/mac/test-cors.sh
```

## 注意事项

1. **执行权限**：Linux/Mac脚本需要执行权限
   ```bash
   chmod +x scripts/linux/*.sh
   chmod +x scripts/mac/*.sh
   ```

2. **工作目录**：所有脚本应该从项目根目录运行
   ```bash
   # 正确 ✅
   cd /path/to/power-claw-bot_go
   ./scripts/windows/install.ps1
   
   # 错误 ❌
   cd scripts/windows
   ./install.ps1
   ```

3. **环境要求**：
   - Go 1.21+ 已安装
   - PowerShell 5.1+ (Windows)
   - Bash 4.0+ (Linux/Mac)
   - curl (用于test-cors脚本)
