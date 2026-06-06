# 贡献指南

感谢你对 Power Claw Bot 项目的关注！

## 开发环境设置

### 环境要求
- Go 1.22+
- Node.js 18+ (用于 MCP 工具)
- Python 3.10+ (用于 Python 工具)

### 克隆项目
```bash
git clone <repository-url>
cd power-claw-bot_go
```

### 安装依赖
```bash
# Windows
.\scripts\windows\install.ps1 install

# Linux
./scripts/linux/install.sh install

# macOS
./scripts/mac/install.sh install
```

## 项目结构

请查看项目根目录的 [README.md](../README.md) 了解完整的项目结构。

主要目录：
- `gateway/` - 网关服务
- `common/` - 公共接口
- `scripts/` - 跨平台脚本
- `docs/` - 项目文档

## 开发规范

### 代码规范
1. **注释要求**：必须使用中文注释
2. **接口定义**：在 `common/interfaces` 包中定义接口
3. **依赖注入**：使用 `ore` 容器获取接口实现
4. **详细规范**：参考 [docs/CLAUDE.md](../docs/CLAUDE.md)

### 提交规范
使用语义化的提交信息：
```
<type>(<scope>): <subject>

<body>
```

类型（type）：
- `feat`: 新功能
- `fix`: 修复bug
- `refactor`: 重构
- `docs`: 文档更新
- `style`: 代码格式调整
- `test`: 测试相关
- `chore`: 构建/工具链相关

示例：
```
feat(gateway): 添加CORS跨域支持

- 配置gin-contrib/cors中间件
- 支持http://localhost:5173前端源
- 禁用自动重定向避免CORS问题
```

## 测试

### 运行测试
```bash
# Windows
.\scripts\windows\install.ps1 test

# Linux/Mac
./scripts/linux/install.sh test
```

### CORS测试
```bash
# Windows
.\scripts\windows\test-cors.ps1

# Linux/Mac
./scripts/linux/test-cors.sh
```

## 构建

### 开发构建
```bash
cd gateway
go build -o gateway.exe .   # Windows
go build -o gateway .       # Linux/Mac
```

### 生产构建
```bash
# Windows
.\scripts\windows\install.ps1 build

# Linux/Mac
./scripts/linux/install.sh build
```

## 文档

在修改代码时，请同时更新相关文档：
- API变更：更新 [README.md](../README.md)
- 新功能：在 [docs/](../docs/) 目录添加说明
- 架构变更：更新架构文档

## 提交Pull Request

1. Fork 本仓库
2. 创建你的特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交你的修改 (`git commit -m 'feat: Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启一个 Pull Request

### PR检查清单
- [ ] 代码遵循项目规范
- [ ] 添加了必要的测试
- [ ] 更新了相关文档
- [ ] 所有测试通过
- [ ] Commit信息符合规范

## 问题反馈

在提交issue时，请提供：
- 问题的详细描述
- 复现步骤
- 期望行为
- 实际行为
- 环境信息（操作系统、Go版本等）

## 获取帮助

- 查看 [文档](../docs/INDEX.md)
- 提交 [Issue](../../issues)
- 阅读 [README](../README.md)

## 许可证

本项目采用 MIT 许可证。详见 [LICENSE](../LICENSE) 文件。
