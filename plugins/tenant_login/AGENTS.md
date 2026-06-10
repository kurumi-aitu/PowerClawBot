# Tenant Login WASM 插件

## 概述

`tenant_login` 是一个 WebAssembly 插件，用于与租户平台进行交互。提供用户登录信息获取、租户余额查询、用量消耗提交等功能。

插件采用 WASM 沙箱运行，通过宿主函数实现 HTTP 请求、RSA 签名和时间戳获取，确保安全性和可移植性。

---

## 功能列表

| 函数 | 说明 | 输入 | 输出 |
|------|------|------|------|
| `get_user_info` | 获取用户登录信息 | `{"token": "xxx"}` | `{"id": "xxx", "userName": "xxx", "avatar": "xxx"}` |
| `get_balance` | 获取租户余额 | `{"tenantId": "xxx"}` | `{"success": true, "data": {"tenantId": "xxx", "amount": 100.0}}` |
| `consume_usage` | 提交用量消耗 | `{"tenantId": "xxx", "amount": 100}` | `{"success": true, "message": "..."}` |

---

## 架构设计

```
┌─────────────────────────────────────────────────────────────┐
│                        WASM 插件                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐ │
│  │ get_user_info│  │ get_balance │  │   consume_usage     │ │
│  └──────┬──────┘  └──────┬──────┘  └──────────┬──────────┘ │
│         │                │                     │            │
│         ▼                ▼                     ▼            │
│  ┌──────────────────────────────────────────────────────┐  │
│  │                    宿主函数接口                        │  │
│  │  host_http_get │ host_http_post │ host_sign_rsa │ ... │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                      宿主程序 (Go)                          │
│  ┌──────────────────────────────────────────────────────┐  │
│  │                   WasmRuntime                         │  │
│  │  - LoadPlugin()    - GetUserInfo()                    │  │
│  │  - GetBalance()    - ConsumeUsage()                   │  │
│  └──────────────────────────────────────────────────────┘  │
│                           │                                 │
│                           ▼                                 │
│  ┌──────────────────────────────────────────────────────┐  │
│  │                  外部租户平台 API                      │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## 配置说明

### .env 文件

插件目录下创建 `.env` 文件，用于配置连接参数和密钥：

```env
# 租户平台 API 地址（必需）
BASE_URL=https://tenant-platform.example.com

# RSA 私钥（PEM 格式），用于签名请求（consume_usage 必需）
PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC7...
-----END PRIVATE KEY-----"

# 组件ID（consume_usage 必需）
COMPONENT_ID=your-component-id
```

### 配置项说明

| 配置项 | 必需 | 说明 |
|--------|------|------|
| `BASE_URL` | 是 | 租户平台 API 基础地址 |
| `PRIVATE_KEY` | 否 | RSA 私钥（PEM 格式），用于 `consume_usage` 签名 |
| `COMPONENT_ID` | 否 | 组件ID，用于 `consume_usage` 请求 |

---

## 宿主函数接口

插件依赖以下宿主函数：

| 函数 | 签名 | 说明 |
|------|------|------|
| `host_http_get` | `(urlPtr, urlLen, headerKeyPtr, headerKeyLen, headerValPtr, headerValLen) → uint64` | HTTP GET 请求 |
| `host_http_post` | `(urlPtr, urlLen, bodyPtr, bodyLen, headerKeyPtr, headerKeyLen) → uint64` | HTTP POST 请求 |
| `host_log` | `(msgPtr, msgLen) → void` | 输出日志 |
| `host_sign_rsa` | `(dataPtr, dataLen, keyPtr, keyLen) → uint64` | RSA-SHA256 签名 |
| `host_get_timestamp` | `() → uint64` | 获取当前时间戳（毫秒） |

---

## 导出函数详细说明

### 1. get_user_info

获取用户登录信息，调用外部平台 `/user/info` 接口。

**输入参数：**

```json
{
  "token": "jwt-token-string",
  "baseUrl": "https://tenant-platform.example.com",  // 可选，未提供则从 .env 读取
  "envContent": "BASE_URL=..."  // 可选，.env 文件内容
}
```

**输出结果：**

```json
{
  "id": "434323232898938331",
  "userName": "用户名",
  "avatar": "https://example.com/avatar.jpg"
}
```

**请求流程：**

1. 解析输入配置
2. 从 `.env` 补充 `baseUrl`（如果未提供）
3. 调用 `host_http_get` 请求 `{baseUrl}/user/info`
4. 解析响应并返回用户信息

---

### 2. get_balance

获取指定租户的余额信息。

**输入参数：**

```json
{
  "tenantId": "tenant-123",
  "envContent": "BASE_URL=..."  // 可选
}
```

**输出结果：**

```json
{
  "success": true,
  "data": {
    "tenantId": "tenant-123",
    "amount": 100.50
  }
}
```

**请求流程：**

1. 解析输入配置
2. 从 `.env` 读取 `baseUrl`
3. 调用 `host_http_post` 请求 `{baseUrl}/tenant/balance`
4. 返回余额信息

---

### 3. consume_usage

提交租户用量消耗，需要 RSA 签名认证。

**输入参数：**

```json
{
  "tenantId": "tenant-123",
  "amount": 100,
  "envContent": "BASE_URL=...\nPRIVATE_KEY=...\nCOMPONENT_ID=..."
}
```

**输出结果：**

```json
{
  "success": true,
  "message": "用量消耗成功"
}
```

**请求流程：**

1. 解析输入配置
2. 从 `.env` 读取 `baseUrl`、`privateKey`、`componentId`
3. 获取当前时间戳（通过 `host_get_timestamp`）
4. 使用 RSA 私钥对时间戳签名（通过 `host_sign_rsa`）
5. 构建请求体：

```json
{
  "tenantId": "tenant-123",
  "componentId": "comp-456",
  "timestamp": 1700000000000,
  "sk": "base64-encoded-signature"
}
```

6. 调用 `host_http_post` 请求 `{baseUrl}/tenant/consume`
7. 返回处理结果

**签名算法：**

- 算法：RSA-SHA256
- 输入：时间戳字符串（毫秒）
- 输出：Base64 编码的签名

---

## 编译

```bash
cd plugins/tenant_login
GOOS=wasip1 GOARCH=wasm go build -o plugin.wasm .
```

---

## 使用示例

### 加载插件

```go
import "power-claw-bot/gateway/wasm"

// 创建运行时
runtime := wasm.NewRuntime(logger)

// 加载插件（自动读取同目录下 .env 文件）
err := runtime.LoadPlugin(wasm.PluginConfig{
    Name: "tenant_login",
    Path: "./plugins/tenant_login/plugin.wasm",
    // BaseURL 可留空，从 .env 读取
})
```

### 获取用户信息

```go
userInfo, err := runtime.GetUserInfo("tenant_login", "jwt-token")
if err != nil {
    log.Fatal(err)
}

fmt.Printf("用户ID: %s\n", userInfo.ID)
fmt.Printf("用户名: %s\n", userInfo.UserName)
fmt.Printf("头像: %s\n", userInfo.Avatar)
```

### 获取租户余额

```go
balance, err := runtime.GetBalance("tenant_login", "tenant-123")
if err != nil {
    log.Fatal(err)
}

fmt.Printf("余额: %.2f\n", balance.Data.Amount)
```

### 提交用量消耗

```go
consume, err := runtime.ConsumeUsage("tenant_login", "tenant-123", 100)
if err != nil {
    log.Fatal(err)
}

fmt.Printf("结果: %s\n", consume.Message)
```

---

## 文件结构

```
plugins/tenant_login/
├── main.go           # 插件源码
├── go.mod            # Go 模块配置
├── plugin.wasm       # 编译产物
├── .env              # 配置文件（不提交到 Git）
├── .env.example      # 配置示例
├── .gitignore        # Git 忽略规则
├── README.md         # 说明文档
└── AGENTS.md         # 本文档
```

---

## 安全说明

1. **WASM 沙箱**：插件运行在隔离的 WASM 环境中，无法直接访问文件系统
2. **宿主函数**：所有外部操作通过宿主函数实现，宿主可控制权限
3. **RSA 签名**：私钥存储在 `.env` 文件中，由宿主读取后传入插件
4. **配置隔离**：每个插件独立读取自己目录下的 `.env` 文件

---

## 错误处理

插件返回统一的错误格式：

```json
{
  "success": false,
  "error": "错误信息"
}
```

常见错误：

| 错误信息 | 说明 |
|----------|------|
| `输入为空，请先调用 set_input` | 未设置输入数据 |
| `解析配置失败` | 输入 JSON 格式错误 |
| `token 不能为空` | 缺少必需的 token 参数 |
| `baseUrl 不能为空` | 未提供且 .env 中未配置 |
| `PRIVATE_KEY 未配置` | consume_usage 需要私钥但未配置 |
| `COMPONENT_ID 未配置` | consume_usage 需要组件ID但未配置 |
| `RSA 签名失败` | 私钥格式错误或签名失败 |
| `HTTP 请求失败` | 网络请求异常 |

---

## 依赖

| 依赖 | 版本 | 说明 |
|------|------|------|
| Go | 1.25+ | WASM 编译支持 |
| wazero | latest | WASM 运行时（宿主侧） |

---

## 更新日志

### v1.1.0
- 新增 `get_balance` 函数，获取租户余额
- 新增 `consume_usage` 函数，提交用量消耗
- 新增宿主函数：`host_http_post`、`host_sign_rsa`、`host_get_timestamp`
- 支持从 `.env` 读取 `PRIVATE_KEY` 和 `COMPONENT_ID`

### v1.0.0
- 初始版本
- 实现 `get_user_info` 函数
- 支持从 `.env` 读取 `BASE_URL`
