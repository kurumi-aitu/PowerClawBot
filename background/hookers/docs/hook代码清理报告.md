# Hook 代码清理报告

## 一、`background/hookers/` (客户端)

### 1. `hook_types.go` — 向后兼容代码 + 无用类型

| 行号 | 问题类型 | 代码 | 分析 |
|------|----------|------|------|
| **66-67** | 向后兼容 | `Endpoint string \`yaml:"endpoint,omitempty"\`` | 已被 `ListenPort` 替代，从未被连接逻辑使用 |
| **92-93** | 向后兼容 | `Endpoint string \`json:"endpoint,omitempty"\`` | 同上 |
| **106-122** | 遗留代码 | `PreRegisteredHook struct` | 旧架构残留，从未被引用 |
| **124-132** | 遗留代码 | `ClientInfo struct` | 旧架构残留，从未被引用 |
| **134-148** | 遗留代码 | `ConnectedClientInfo struct` | 旧架构残留，从未被引用 |
| **172-177** | 遗留代码 | `IGrpcHooker interface` | 从未被使用 |

**建议**：全部删除

---

### 2. `base_grpc_hooker.go` — 向后兼容方法

| 行号 | 问题类型 | 代码 | 分析 |
|------|----------|------|------|
| **207-214** | 向后兼容 | `SetConn(conn *grpc.ClientConn)` | 连接逻辑已改为 `Connect()` 方法，从未被外部调用 |

**建议**：删除

---

### 3. `impls/go_plugin_hooker.go` — 未使用实现

| 行号 | 问题类型 | 代码 | 分析 |
|------|----------|------|------|
| **9** | 未使用导入 | `"google.golang.org/grpc"` | 仅用于 `SetConn` |
| **104-106** | 无用方法 | `SetConn(conn *grpc.ClientConn) {}` | 空实现 |
| **整体** | 遗留代码 | `GoPluginHooker` 整个类型 | 工厂函数只支持 `HookTypeGrpc`，从未创建此类型 |

**建议**：评估是否删除整个文件

---

### 4. `impls/web_hooker.go` — 未使用实现

| 行号 | 问题类型 | 代码 | 分析 |
|------|----------|------|------|
| **14** | 未使用导入 | `"google.golang.org/grpc"` | 仅用于 `SetConn` |
| **88-90** | 无用方法 | `SetConn(conn *grpc.ClientConn) {}` | 空实现 |
| **整体** | 遗留代码 | `WebHooker` 整个类型 | 工厂函数只支持 `HookTypeGrpc`，从未创建此类型 |

**建议**：评估是否删除整个文件

---

### 5. `register.go` — 无用导出函数

| 行号 | 问题类型 | 代码 | 分析 |
|------|----------|------|------|
| **59-70** | 无用函数 | `GetMessageHookManager()` | 外部通过 `serverids` 获取，此函数从未被调用 |
| **72-83** | 无用函数 | `GetTenantHookManager()` | 同上 |

**建议**：删除

---

## 二、`hookers/` (子模块)

### 6. `message_hooks/proto/types.go` — 未使用字段和类型

| 行号 | 问题类型 | 代码 | 分析 |
|------|----------|------|------|
| **7** | 无用字段 | `User.PasswordHash` | 安全敏感，不应传递给钩子 |
| **9-10** | 无用字段 | `User.CreatedAt/UpdatedAt` | 钩子不需要 |
| **12** | 无用字段 | `User.LastLoginAt` | 钩子不需要 |
| **13-14** | 无用字段 | `User.Agent/AgentType` | 钩子不需要 |
| **60-68** | 遗留代码 | `TenantUserInfo struct` | 从未被引用 |

**建议**：删除多余字段和类型

---

### 7. `message_hooks/proto/service.go` — 未使用工具函数

| 行号 | 问题类型 | 代码 | 分析 |
|------|----------|------|------|
| **180-188** | 无用函数 | `FromGoUser()` | 从未被调用 |
| **190-199** | 无用函数 | `FromGoSessionContext()` | 从未被调用 |
| **201-210** | 无用函数 | `FromGoToolContext()` | 从未被调用 |
| **212-214** | 无用函数 | `FormatError()` | 从未被调用 |

**建议**：全部删除

---

## 三、汇总表

| 文件 | 问题类型 | 描述 | 建议 |
|------|----------|------|------|
| `hook_types.go` | 向后兼容 | `Endpoint` 字段 | 删除 |
| `hook_types.go` | 遗留代码 | `PreRegisteredHook`、`ClientInfo`、`ConnectedClientInfo` | 删除 |
| `hook_types.go` | 遗留代码 | `IGrpcHooker` 接口 | 删除 |
| `base_grpc_hooker.go` | 向后兼容 | `SetConn` 方法 | 删除 |
| `impls/go_plugin_hooker.go` | 遗留代码 | `GoPluginHooker` 未被工厂创建 | 评估删除 |
| `impls/web_hooker.go` | 遗留代码 | `WebHooker` 未被工厂创建 | 评估删除 |
| `register.go` | 无用函数 | `GetMessageHookManager()`、`GetTenantHookManager()` | 删除 |
| `proto/types.go` | 无用字段 | `User` 多余字段 | 删除 |
| `proto/types.go` | 遗留代码 | `TenantUserInfo` | 删除 |
| `proto/service.go` | 无用函数 | `FromGo*()`、`FormatError()` | 删除 |

---

## 四、架构问题

### 1. `GoPluginHooker` 和 `WebHooker` 是架构残留

`hook_factory.go` 只支持 `HookTypeGrpc`，但 `isValidHookType()` 仍验证 `goPlugin` 和 `webhook`。

**建议**：要么工厂添加支持，要么删除对应实现。

### 2. `endpoint` 字段是死配置

`HookConfig` 和 `HookRegistration` 中的 `Endpoint` 字段从未被使用。

**建议**：删除或标记为已弃用。

---

## 五、优先级

**高优先级（立即清理）**：
1. `PreRegisteredHook`、`ClientInfo`、`ConnectedClientInfo`
2. `IGrpcHooker` 接口 + 所有 `SetConn` 方法
3. `proto/` 中的 `FromGo*` 工具函数
4. `proto/User` 中的多余字段（特别是 `PasswordHash`）
5. `register.go` 中的无用导出函数

**中优先级（评估后清理）**：
1. `GoPluginHooker` 和 `WebHooker`
2. `Endpoint` 字段
3. `TenantUserInfo` 类型
