# Token Usage 钩子插件

## 概述

`token_usage` 是一个 `goPlugin` 类型的钩子插件，用于与租户平台交互，提供余额检查和 token 用量消耗功能。

## 触发点

| 触发点 | 说明 |
|--------|------|
| `before_session_message` | 记录当前 token 用量到缓存，调用 `get_balance` 检查余额，余额不足则拦截执行 |
| `after_session_message` | 计算本轮消耗量，调用 `consume_usage` 提交消耗到租户平台 |

## 核心逻辑

### before_session_message

1. 解析 `UserSessionContext`，记录当前会话 ID 和 token 用量到内存缓存
2. 调用租户平台 `GET /tenant/balance?tenantId={tenantId}` 查询余额
3. 如果 `amount <= 0`，返回错误 `余额不足，无法继续对话`，拦截执行

### after_session_message

1. 从缓存获取 `before_session_message` 记录的 token 用量
2. 计算消耗量：`当前 TotalTokens - before 时的 TotalTokens`
3. 如果消耗量 > 0，调用 `POST /tenant/consume` 提交消耗
4. 请求体包含 RSA-SHA256 签名（对时间戳签名）

## 配置说明

编辑 `hook.yaml` 中的 `extra` 字段：

```yaml
extra:
  # 租户平台 API 地址（必需）
  base_url: https://tenant-platform.example.com
  # 租户 ID（必需）
  tenant_id: your-tenant-id
  # 组件 ID（必需）
  component_id: your-component-id
  # RSA 私钥 PEM 格式（consume_usage 签名必需）
  private_key: |
    -----BEGIN PRIVATE KEY-----
    your-private-key-here
    -----END PRIVATE KEY-----
```

## 编译

```bash
# Linux/macOS（Go plugin 仅支持这两个平台）
CGO_ENABLED=1 go build -buildmode=plugin -o hook.so .

# 或使用构建脚本
bash build.sh
```

> **注意**：Go plugin 不支持 Windows。插件需要在 Linux 环境下编译。

## 部署

1. 编译生成 `hook.so`
2. 将 `hook.so` 和 `hook.yaml` 放到 `hooks/token_usage/` 目录
3. 编辑 `hook.yaml` 配置租户平台信息
4. 重启服务，插件自动加载

## 租户平台 API

### get_balance — 查询余额

```
GET {base_url}/tenant/balance?tenantId={tenantId}
```

响应：
```json
{
  "success": true,
  "data": {
    "tenantId": "tenant-123",
    "amount": 100.50
  }
}
```

### consume_usage — 提交用量消耗

```
POST {base_url}/tenant/consume
Content-Type: application/json

{
  "tenantId": "tenant-123",
  "componentId": "comp-456",
  "timestamp": 1700000000000,
  "sk": "base64-encoded-rsa-signature"
}
```

签名流程：
1. 获取当前时间戳（毫秒）
2. 使用 RSA-SHA256 对时间戳字符串签名
3. 将签名 Base64 编码后作为 `sk` 参数
