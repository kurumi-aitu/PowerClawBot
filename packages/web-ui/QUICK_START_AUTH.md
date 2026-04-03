# 用户认证快速启动指南

## 已实现的功能 ✅

### 1. 用户认证核心功能
- ✅ 用户注册
- ✅ 用户登录  
- ✅ 用户登出
- ✅ Token 自动刷新
- ✅ 路由守卫保护
- ✅ 用户信息展示

### 2. 前端页面
- ✅ 登录页面 `/login`
- ✅ 注册页面 `/register`
- ✅ 主布局用户信息展示和登出功能

### 3. 技术实现
- ✅ Pinia Store 状态管理
- ✅ LocalStorage 持久化
- ✅ Axios 请求/响应拦截器
- ✅ Vue Router 路由守卫
- ✅ Element Plus UI 组件
- ✅ 中英文国际化支持

## 文件清单

```
packages/web-ui/src/
├── api/
│   ├── users.ts                 # 用户 API 接口
│   └── index.ts                 # API 拦截器（已更新）
├── stores/
│   └── user.ts                  # 用户状态管理
├── views/
│   ├── Login/
│   │   └── index.vue           # 登录页面
│   └── Register/
│       └── index.vue           # 注册页面
├── layouts/
│   └── MainLayout.vue          # 主布局（已更新）
├── router/
│   └── index.ts                # 路由配置（已更新）
├── locales/
│   ├── zh-CN.ts                # 中文翻译（已更新）
│   └── en-US.ts                # 英文翻译（已更新）
└── App.vue                     # 应用入口（已更新）
```

## 测试步骤

### 1. 启动后端服务
```bash
# 确保后端服务运行在 http://localhost:3000
cd packages/gateway
npm run dev
```

### 2. 启动前端服务
```bash
cd packages/web-ui
npm run dev
```

### 3. 测试注册功能
1. 浏览器访问 `http://localhost:5173`
2. 自动跳转到 `/login`
3. 点击"立即注册"
4. 输入信息：
   - 用户名：test_user（3-30字符）
   - 密码：123456（至少6字符）
   - 确认密码：123456
5. 点击"注册"
6. 成功后自动跳转回登录页

### 4. 测试登录功能
1. 输入刚注册的用户名和密码
2. 点击"登录"
3. 成功后跳转到 `/chat` 页面
4. 右上角显示用户信息（头像 + 用户名）

### 5. 测试用户信息展示
1. 点击右上角的用户信息区域
2. 下拉菜单显示：
   - 用户角色标签（普通用户/管理员）
   - 退出登录按钮

### 6. 测试登出功能
1. 点击"退出登录"
2. 确认对话框弹出
3. 点击"确定"
4. 自动跳转回 `/login`

### 7. 测试路由守卫
1. 登出后，尝试直接访问 `/chat`
2. 应该自动重定向到 `/login?redirect=/chat`
3. 登录成功后，自动跳转回 `/chat`

### 8. 测试 Token 持久化
1. 登录后刷新页面
2. 用户状态应该保持（不会被登出）
3. 关闭浏览器重新打开
4. 用户状态应该仍然保持

## 后端 API 要求

确保后端实现了以下接口：

### POST /api/users/register
```typescript
// 请求
{
  username: string;
  password: string;
  role?: 'admin' | 'user';
}

// 响应
{
  success: true;
  data: {
    id: string;
    username: string;
    role: string;
    createdAt: number;
  }
}
```

### POST /api/users/login
```typescript
// 请求
{
  username: string;
  password: string;
}

// 响应
{
  success: true;
  data: {
    user: {
      id: string;
      username: string;
      role: 'admin' | 'user';
    };
    accessToken: string;
    refreshToken: string;
  }
}
```

### POST /api/users/logout
```typescript
// 请求头
Authorization: Bearer <accessToken>

// 响应
{
  success: true;
  message: string;
}
```

### POST /api/users/refresh
```typescript
// 请求
{
  refreshToken: string;
}

// 响应
{
  success: true;
  data: {
    accessToken: string;
    refreshToken: string;
  }
}
```

## 环境变量配置

确保 `.env` 或 `.env.local` 文件中配置：

```env
VITE_API_BASE_URL=http://localhost:3000/api
```

## 调试技巧

### 1. 查看 Token
打开浏览器开发者工具 > Application > Local Storage：
- `power_claw_access_token`
- `power_claw_refresh_token`
- `power_claw_user_info`

### 2. 查看网络请求
打开浏览器开发者工具 > Network：
- 检查 API 请求是否携带 `Authorization` 头
- 检查响应状态码和数据格式

### 3. 查看控制台日志
打开浏览器开发者工具 > Console：
- 查看认证相关的日志输出
- 查看错误信息

## 常见问题排查

### Q1: 登录后立即被登出
**原因**：Token 可能无效或过期
**解决**：
1. 检查后端 Token 生成逻辑
2. 检查 Token 有效期设置
3. 清除 localStorage 重新登录

### Q2: API 请求返回 401
**原因**：Token 未正确携带或已过期
**解决**：
1. 检查请求拦截器是否正常工作
2. 检查 Token 是否存在于 localStorage
3. 检查后端 Token 验证逻辑

### Q3: Token 刷新失败
**原因**：RefreshToken 无效或过期
**解决**：
1. 检查 RefreshToken 有效期
2. 检查后端刷新接口逻辑
3. 重新登录获取新 Token

### Q4: 路由守卫不生效
**原因**：路由配置问题
**解决**：
1. 检查路由 meta 中的 `requiresAuth` 是否正确设置
2. 检查 UserStore 中的 `isLoggedIn` 计算属性
3. 查看浏览器控制台是否有路由错误

## 生产环境注意事项

1. **HTTPS**：生产环境必须使用 HTTPS
2. **Token 安全**：
   - AccessToken 短期有效（建议 15-30 分钟）
   - RefreshToken 长期有效（建议 7-30 天）
3. **XSS 防护**：确保输入内容经过适当的转义
4. **CSRF 防护**：考虑实现 CSRF Token
5. **环境变量**：使用 `.env.production` 配置生产环境 API 地址

## 下一步优化建议

- [ ] 添加"记住我"功能
- [ ] 添加"忘记密码"功能  
- [ ] 添加密码强度检测
- [ ] 添加验证码功能
- [ ] 添加第三方登录（OAuth）
- [ ] 添加用户资料编辑
- [ ] 添加密码修改功能
- [ ] 添加登录日志记录
- [ ] 优化错误提示 UX

## 支持

如有问题，请查看：
- `README_USER_AUTH.md` - 详细实现说明
- 项目 Issues
- 开发文档
