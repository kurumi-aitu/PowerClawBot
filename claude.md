# Power Claw Bot 项目规范

## 基本规范
- **必须使用中文注释**
- **必须使用中文回复**
- 每次操作完不需要生成说明文档，除非用户要求生成

---

## 项目结构

```
power-claw-bot/
├── background/                 # Go 后端服务
│   ├── ai/                    # AI 模型调用模块
│   ├── common/                # 公共模块（接口、配置、消息类型）
│   │   ├── config/           # 配置结构体定义
│   │   ├── interfaces/       # 核心接口定义
│   │   ├── messages/         # 消息类型定义
│   │   └── serverIds/        # 服务 ID 和容器获取
│   ├── embed/                 # 嵌入向量模块
│   ├── env/                   # 环境变量管理
│   ├── execute/               # 命令执行模块
│   ├── gateway/               # HTTP 网关服务（gin 框架）
│   │   ├── routes/           # 路由处理器
│   │   ├── services/         # 业务服务层
│   │   └── middleware/       # 中间件
│   ├── impls/                 # 接口实现
│   ├── jsonrpc_transport/    # JSON-RPC 传输层
│   ├── logger/                # 日志模块
│   ├── mcps/                  # MCP 工具模块
│   ├── memory/                # 记忆模块
│   ├── node-manager/         # Node.js 进程管理
│   ├── prompt/                # 提示词模块
│   ├── python-manager/       # Python 进程管理
│   ├── rag/                   # RAG 知识检索模块
│   ├── tasks/                 # 任务调度模块
│   └── go.work               # Go workspace 配置
│
├── front/                      # 前端项目（pnpm monorepo）
│   ├── packages/
│   │   ├── api-gateway/      # 共享 API 类型和函数（TypeScript）
│   │   │   ├── src/
│   │   │   │   ├── api/      # API 请求封装
│   │   │   │   ├── types/    # 共享类型定义
│   │   │   │   ├── config/   # WebSocket 配置
│   │   │   │   └── utils/    # 工具函数
│   │   │   └── package.json
│   │   │
│   │   ├── web-ui/           # Web 管理界面（Vue 3 + Element Plus）
│   │   │   ├── src/
│   │   │   │   ├── views/    # 页面组件
│   │   │   │   ├── components/ # 通用组件
│   │   │   │   ├── stores/   # Pinia 状态管理
│   │   │   │   ├── locales/  # 国际化文件
│   │   │   │   ├── router/   # 路由配置
│   │   │   │   └── api/      # API 调用层
│   │   │   └── package.json
│   │   │
│   │   ├── desktop/          # 桌面客户端（React + Electron）
│   │   │   ├── src/
│   │   │   │   ├── components/
│   │   │   │   │   ├── views/    # 页面组件
│   │   │   │   │   ├── layout/   # 布局组件
│   │   │   │   │   └── common/   # 通用组件
│   │   │   │   ├── context/      # React Context
│   │   │   │   ├── services/     # API 服务层
│   │   │   │   ├── locales/      # 国际化文件
│   │   │   │   ├── types/        # 类型定义
│   │   │   │   └── styles/       # 样式文件
│   │   │   ├── background/       # Electron 主进程
│   │   │   └── package.json
│   │   │
│   │   └── vibe-coding/      # Vibe Coding 模块
│   │
│   ├── node_modules/
│   └── package.json          # monorepo 根配置
│
├── scripts/                    # 构建和部署脚本
├── publish/                    # 发布配置
└── CLAUDE.md                   # 本文件
```

---

## 技术栈

### 后端（Go）
- **Go 版本**: 1.25.0
- **HTTP 框架**: gin
- **依赖注入**: ore 容器（`github.com/firasdarwish/ore`）
- **WebSocket**: gorilla/websocket
- **数据库**: MongoDB
- **AI 模型**: OpenAI API 兼容（sashabaranov/go-openai）
- **MCP**: Model Context Protocol（modelcontextprotocol/go-sdk）

### 前端 - Web UI（Vue 3）
- **框架**: Vue 3 + TypeScript
- **UI 库**: Element Plus
- **状态管理**: Pinia
- **路由**: Vue Router
- **国际化**: vue-i18n
- **构建工具**: Vite

### 前端 - Desktop（React + Electron）
- **框架**: React 18 + TypeScript
- **UI**: Tailwind CSS + Lucide Icons
- **桌面框架**: Electron
- **构建工具**: Vite + vite-plugin-electron

### 共享包（api-gateway）
- **TypeScript**: 共享类型定义和 API 封装
- **导出路径**:
  - `@xyxandwxx/api-gateway` - 主入口
  - `@xyxandwxx/api-gateway/api` - API 函数
  - `@xyxandwxx/api-gateway/types` - 类型定义
  - `@xyxandwxx/api-gateway/enums` - 枚举类型

---

## 代码风格规范

### Go 后端
```go
// 1. 中文注释：所有注释必须使用中文
// RegisterAgentRoutes 注册智能体相关路由
func RegisterAgentRoutes(router *gin.RouterGroup, logger interfaces.ILogger) {
    // ...
}

// 2. 接口定义在 common/interfaces/ 中
// IPowerClawConfig defines the contract for the application configuration.
type IPowerClawConfig interface {
    GetPort() int
    SetPort(port int)
    // ...
}

// 3. 从 ore 容器获取依赖
func getAgentManager() interfaces.IAgentManager {
    return serverids.GetAgentManager()
}

// 4. 路由注册模式
agentRouter := router.Group("/agents")
{
    agentRouter.GET("", func(c *gin.Context) { ... })
    agentRouter.POST("/", func(c *gin.Context) { ... })
}

// 5. 响应格式
c.JSON(http.StatusOK, gin.H{
    "success": true,
    "data":    data,
})
```

### TypeScript 前端
```typescript
// 1. 中文注释
// 加载配置数据
const loadConfig = async () => { ... }

// 2. 接口定义在 api-gateway/src/types/ 中
export interface IAgent {
    name: string;
    describe: string;
    // ...
}

// 3. Web UI 使用 Vue 3 Composition API
<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useI18n } from 'vue-i18n';

const { t } = useI18n();
const loading = ref(false);
</script>

// 4. Desktop 使用 React 函数组件
export default function SettingsView() {
    const t = useT();
    const [loading, setLoading] = useState(false);
    // ...
}
```

---

## 关键约定

### 桌面项目（@packages/desktop）
- `前后端通信` 和 `多窗口之间通信` 都必须使用 `@packages/desktop/background/Window` 中的导出函数 `getCurrentWindow` 返回的接口
- `前端` 和 `后端` 注册的函数名称格式必须是 `<controllName>/<methodName>`

### 后端模块引用
- `common` 模块中定义的接口，在其他模块中使用必须从 `ore` 容器中进行获取
- 使用 `serverids.GetXxx()` 方法获取容器中的服务实例

### 前端包引用
- 共享类型定义在 `@xyxandwxx/api-gateway/types` 中
- API 请求封装在 `@xyxandwxx/api-gateway/api` 中
- 国际化使用 `vue-i18n`（web-ui）或自定义 `LanguageContext`（desktop）

### 配置管理
- 后端配置结构体定义在 `background/common/config/` 中
- 配置接口定义在 `background/common/interfaces/power_claw_config.go`
- 前端通过 `configApi.get()` 和 `configApi.save()` 读写配置

### 国际化
- Web UI: `src/locales/zh-CN.ts` 和 `src/locales/en-US.ts`
- Desktop: `src/locales/zh-CN.json` 和 `src/locales/en-US.json`
- 所有用户可见文本必须使用国际化 key

---

## API 路由规范

### 路由前缀
- 智能体: `/api/agents`
- 技能: `/api/skills`
- 工具: `/api/tools`
- 模型: `/api/models`
- 配置: `/api/config`
- 会话: `/api/session`
- 用户: `/api/users`
- RAG: `/api/knowledge`

### 响应格式
```json
{
    "success": true,
    "data": { ... },
    "message": "操作成功"
}
```

### 错误响应
```json
{
    "success": false,
    "error": "错误信息"
}
```

---

## 开发命令

### 后端
```bash
# 启动网关服务
cd background/gateway
go run .

# 或使用编译后的可执行文件
./gateway.exe
```

### 前端
```bash
# 安装依赖
cd front
pnpm install

# 开发模式（同时启动 gateway 和 web-ui）
pnpm dev

# 单独启动
pnpm dev:gateway
pnpm dev:web-ui

# 构建
pnpm build

# 桌面客户端开发
pnpm --filter desktop electron:dev
```

---

## 依赖注入（ore 容器）

### 注册服务
```go
// 在模块的 Register() 函数中注册
func Register() {
    ore.RegisterFunc[interfaces.IKnowledgeManager](
        ore.Singleton,
        func(ctx context.Context) (interfaces.IKnowledgeManager, context.Context) {
            return NewKnowledgeManager(), ctx
        },
    )
}
```

### 获取服务
```go
// 通过 serverIds 包中的辅助函数获取
func getAgentManager() interfaces.IAgentManager {
    return serverids.GetAgentManager()
}
```

---

## 注意事项

1. **中文注释**: 所有代码注释必须使用中文
2. **中文回复**: 与用户交流时必须使用中文
3. **接口优先**: 依赖通过接口定义，使用 ore 容器管理生命周期
4. **类型共享**: 前后端共享的类型定义在 `api-gateway` 包中
5. **国际化**: 所有用户可见文本必须使用国际化 key
6. **错误处理**: 统一使用 `{ success: false, error: "..." }` 格式返回错误
