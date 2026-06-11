# Token Usage 钩子插件

## 概述

`token_usage` 是一个 `goPlugin` 类型的钩子插件，用于与租户平台交互，提供余额检查和 token 用量消耗功能。

> [钩子项目说明](README.md)

---

## 功能列表

| 触发点 | 说明 |
|--------|------|
| `before_session_message` | 记录 token 用量，检查余额，余额不足则拦截 |
| `after_session_message` | 计算消耗量，提交到租户平台 |

| 内部函数 | 说明 |
|----------|------|
| `getBalance` | 查询租户余额 |
| `consumeUsage` | 提交用量消耗（RSA 签名） |
| `signRSASHA256` | RSA-SHA256 签名 |

---

## 配置说明

### 配置文件

`hook.yaml`：

```yaml
name: token_usage
desc: 租户平台 token 用量统计钩子
hookType: goPlugin
hookPoints:
  - before_session_message
  - after_session_message
enable: true
extra:
  base_url: https://tenant-platform.example.com
  tenant_id: your-tenant-id
  component_id: your-component-id
  private_key: |
    -----BEGIN PRIVATE KEY-----
    your-private-key-here
    -----END PRIVATE KEY-----
```

### 配置项说明

| 配置项 | 必需 | 说明 |
|--------|------|------|
| `base_url` | 是 | 租户平台 API 基础地址 |
| `tenant_id` | 是 | 租户 ID |
| `component_id` | 是 | 组件 ID，用于 consume_usage 请求 |
| `private_key` | 是 | RSA 私钥（PEM 格式），用于签名 |

---

## 核心逻辑

### before_session_message — 检查余额

1. 从 `data` 解析 `UserSessionContext`，提取 `SessionId` 和 `TokensUsage`
2. 将 `SessionId`、`TokensUsage`、`TenantId` 缓存到内存
3. 调用 `GET {base_url}/tenant/balance?tenantId={tenantId}`
4. 如果 `amount <= 0`，返回 `HookResponse{Error: "余额不足，无法继续对话"}`

### after_session_message — 提交消耗

1. 从缓存获取 `before` 时的 `TokensUsage`
2. 计算消耗：`当前 TotalTokens - before TotalTokens`
3. 如果消耗 > 0，调用 `POST {base_url}/tenant/consume`
4. 请求体包含 RSA-SHA256 签名（对时间戳签名）

---

## 编译

```bash
# Linux/macOS
CGO_ENABLED=1 go build -buildmode=plugin -o hook.so .
```

> **注意**：Go plugin 仅支持 Linux/macOS，不支持 Windows。

---

## 错误响应格式

```json
{
  "error": "错误信息"
}
```
