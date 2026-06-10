# 租户登录 Wasm 插件

这是一个 WebAssembly 插件，用于获取租户登录信息。通过调用外部租户平台的 `/user/info` 接口，返回用户信息。

## 功能

- 接收主程序提供的 `token`
- 调用外部租户平台 `GET /user/info` 接口
- 返回用户信息（ID、用户名、头像）

## 编译

```bash
cd plugins/tenant_login
GOOS=wasip1 GOARCH=wasm go build -o plugin.wasm .
```

## 使用方式

### 1. 加载插件

```go
import "power-claw-bot/gateway/wasm"

// 创建运行时
runtime := wasm.NewRuntime(logger)

// 加载插件
err := runtime.LoadPlugin(wasm.PluginConfig{
    Name:    "tenant_login",
    Path:    "./plugins/tenant_login/plugin.wasm",
    BaseURL: "https://tenant-platform.example.com",
})
```

### 2. 调用插件

```go
// 获取用户信息
userInfo, err := runtime.GetUserInfo("tenant_login", "your-jwt-token")
if err != nil {
    log.Fatal(err)
}

fmt.Printf("用户ID: %s\n", userInfo.ID)
fmt.Printf("用户名: %s\n", userInfo.UserName)
fmt.Printf("头像: %s\n", userInfo.Avatar)
```

## 接口说明

### 输入

插件接收 JSON 格式的配置：

```json
{
    "token": "jwt-token-string",
    "baseUrl": "https://tenant-platform.example.com"
}
```

### 输出

插件返回 JSON 格式的用户信息：

```json
{
    "id": "434323232898938331",
    "userName": "用户名",
    "avatar": "https://example.com/avatar.jpg"
}
```

### 错误响应

```json
{
    "success": false,
    "error": "错误信息"
}
```

## 导出函数

| 函数名 | 参数 | 返回值 | 说明 |
|--------|------|--------|------|
| `allocate` | size (uint32) | ptr (uint32) | 分配 WASM 内存 |
| `deallocate` | ptr, size (uint32) | - | 释放 WASM 内存 |
| `set_input` | ptr, length (uint32) | - | 设置输入数据 |
| `get_user_info` | - | packed (uint64) | 执行获取用户信息逻辑 |
| `get_output` | - | packed (uint64) | 获取输出数据指针和长度 |

## 宿主函数

插件依赖以下宿主函数：

| 函数名 | 说明 |
|--------|------|
| `host_http_get` | 发起 HTTP GET 请求 |
| `host_log` | 输出日志 |
