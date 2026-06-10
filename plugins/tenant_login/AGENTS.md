# Tenant Login WASM 插件

## 概述

`tenant_login` 是一个 WebAssembly 插件，用于与租户平台进行交互，提供用户登录信息获取、租户余额查询、用量消耗提交等功能。

---

## 功能列表

| 函数 | 说明 |
|------|------|
| `get_user_info` | 获取用户登录信息 |
| `get_balance` | 获取租户余额 |
| `consume_usage` | 提交用量消耗（需要 RSA 签名） |

---

## 配置说明

### .env 文件

插件目录下创建 `.env` 文件：

```env
# 租户平台 API 地址（必需）
BASE_URL=https://tenant-platform.example.com

# RSA 私钥（PEM 格式），用于 consume_usage 签名
PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC7...
-----END PRIVATE KEY-----"

# 组件ID，用于 consume_usage 请求
COMPONENT_ID=your-component-id
```

### 配置项说明

| 配置项 | 必需 | 说明 |
|--------|------|------|
| `BASE_URL` | 是 | 租户平台 API 基础地址 |
| `PRIVATE_KEY` | 否 | RSA 私钥，`consume_usage` 功能需要 |
| `COMPONENT_ID` | 否 | 组件ID，`consume_usage` 功能需要 |

---

## 核心逻辑

### get_user_info — 获取用户信息

**请求：** `GET {BASE_URL}/user/info`

**请求头：** `Server-Token: {token}`

**响应：**
```json
{
  "id": "434323232898938331",
  "userName": "用户名",
  "avatar": "https://example.com/avatar.jpg"
}
```

---

### get_balance — 获取租户余额

**请求：** `GET {BASE_URL}/tenant/balance?tenantId={tenantId}`

**响应：**
```json
{
  "success": true,
  "data": {
    "tenantId": "tenant-123",
    "amount": 100.50
  }
}
```

---

### consume_usage — 提交用量消耗

**请求：** `POST {BASE_URL}/tenant/consume`

**请求体：**
```json
{
  "tenantId": "tenant-123",
  "componentId": "comp-456",
  "timestamp": 1700000000000,
  "sk": "base64-encoded-signature"
}
```

**签名流程：**
1. 获取当前时间戳（毫秒）
2. 使用 RSA-SHA256 对时间戳字符串进行签名
3. 将签名结果 Base64 编码后作为 `sk` 参数

**响应：**
```json
{
  "success": true,
  "message": "用量消耗成功"
}
```

---

## 宿主函数依赖

| 函数 | 说明 |
|------|------|
| `host_http_get` | HTTP GET 请求 |
| `host_http_post` | HTTP POST 请求 |
| `host_log` | 输出日志 |
| `host_sign_rsa` | RSA-SHA256 签名 |
| `host_get_timestamp` | 获取当前时间戳（毫秒） |

---

## 错误响应格式

```json
{
  "success": false,
  "error": "错误信息"
}
```

---

## 文件结构

```
plugins/tenant_login/
├── main.go           # 插件源码
├── plugin.wasm       # 编译产物
├── .env              # 配置文件（不提交到 Git）
├── .env.example      # 配置示例
└── AGENTS.md         # 本文档
```
