# 用户认证系统实现说明

## 功能概述

已完成前端用户登录注册系统的实现，包括：

### 1. API 层 (`src/api/users.ts`)
- 用户注册接口
- 用户登录接口
- 用户登出接口
- Token 刷新接口
- 获取当前用户信息接口

### 2. 状态管理 (`src/stores/user.ts`)
- 用户信息管理
- Token 管理（AccessToken 和 RefreshToken）
- 本地存储持久化
- 登录/登出/注册等操作
- 自动 Token 刷新

### 3. 页面组件
- **登录页面** (`src/views/Login/index.vue`)
  - 用户名和密码输入
  - 表单验证
  - 跳转到注册页面

- **注册页面** (`src/views/Register/index.vue`)
  - 用户名、密码和确认密码输入
  - 表单验证
  - 密码一致性验证
  - 跳转到登录页面

### 4. 路由配置 (`src/router/index.ts`)
- 添加登录和注册路由
- 实现路由守卫（NavigationGuard）
  - 未登录用户访问受保护页面自动跳转到登录页
  - 已登录用户访问登录/注册页自动跳转到首页
- 所有业务页面标记为需要认证

### 5. API 拦截器增强 (`src/api/index.ts`)
- 请求拦截器：自动添加 Authorization 头
- 响应拦截器：
  - 检测 401 错误
  - 自动刷新 Token
  - Token 刷新失败后清除状态并跳转登录页

### 6. 布局更新 (`src/layouts/MainLayout.vue`)
- 添加用户信息展示
- 用户头像显示（基于用户名首字母）
- 用户角色标签（管理员/普通用户）
- 登出功能和确认对话框

### 7. 应用入口更新 (`src/App.vue`)
- 支持无布局页面（登录/注册）
- 有布局页面（业务页面）

### 8. 国际化支持 (`src/locales/`)
- 中文翻译 (zh-CN)
- 英文翻译 (en-US)

## 使用流程

### 1. 首次访问
1. 用户访问应用任何受保护页面
2. 检测到未登录，自动跳转到 `/login`

### 2. 注册新用户
1. 点击"立即注册"跳转到注册页面
2. 输入用户名（3-30字符，仅支持字母、数字、下划线、连字符）
3. 输入密码（至少6个字符）
4. 确认密码
5. 点击"注册"按钮
6. 注册成功后自动跳转到登录页

### 3. 登录
1. 输入用户名和密码
2. 点击"登录"按钮
3. 登录成功后跳转到首页
4. Token 自动保存到 localStorage

### 4. 使用应用
- 所有 API 请求自动携带 Token
- Token 过期时自动使用 RefreshToken 刷新
- 刷新失败时自动跳转到登录页

### 5. 登出
1. 点击右上角用户信息下拉菜单
2. 选择"退出登录"
3. 确认后清除本地状态
4. 跳转到登录页

## Token 存储

Token 存储在 localStorage 中：
- `power_claw_access_token`: 访问令牌
- `power_claw_refresh_token`: 刷新令牌
- `power_claw_user_info`: 用户信息（JSON）

## 安全特性

1. **密码验证**：前端基本验证，后端进行哈希存储
2. **Token 自动刷新**：AccessToken 过期时自动使用 RefreshToken 刷新
3. **请求拦截**：所有请求自动携带认证信息
4. **路由守卫**：未授权访问自动重定向
5. **状态同步**：登录状态在 Store 中统一管理

## 与后端对接

后端 API 接口：
- `POST /api/users/register` - 用户注册
- `POST /api/users/login` - 用户登录
- `POST /api/users/logout` - 用户登出
- `POST /api/users/refresh` - 刷新 Token
- `GET /api/users/profile` - 获取当前用户信息

所有接口返回格式：
```typescript
{
  success: boolean;
  data?: any;
  message?: string;
  error?: string;
}
```

## 开发注意事项

1. **环境变量**：确保 `VITE_API_BASE_URL` 配置正确
2. **CORS**：后端需要配置 CORS 允许前端跨域请求
3. **Token 有效期**：根据后端配置调整前端的刷新策略
4. **错误处理**：所有 API 错误都会在控制台输出便于调试

## 下一步优化建议

1. 添加"记住我"功能
2. 添加"忘记密码"功能
3. 添加用户个人资料编辑功能
4. 添加密码修改功能
5. 添加更多的表单验证（如密码强度检测）
6. 添加验证码功能
7. 优化错误提示的用户体验
