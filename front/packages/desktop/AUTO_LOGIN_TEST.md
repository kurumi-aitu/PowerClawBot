# 自动登录功能测试指南

## 测试步骤

1. **清除旧数据（可选）**
   - 打开开发者工具（Ctrl+Shift+I 或 F12）
   - 在 Console 中运行：
     ```javascript
     localStorage.clear()
     ```

2. **首次登录**
   - 启动应用：`pnpm electron:dev`
   - 输入用户名和密码
   - **确保勾选"记住登录状态"**
   - 点击登录

3. **检查保存情况**
   - 登录成功后，在开发者工具 Console 中运行：
     ```javascript
     console.log('Token:', localStorage.getItem('power-claw-token'))
     console.log('User:', localStorage.getItem('power-claw-user'))
     console.log('RememberMe:', localStorage.getItem('power-claw-remember-me'))
     ```
   - 应该看到有值返回

4. **测试自动登录**
   - 关闭应用（完全退出）
   - 重新启动应用
   - 查看 Console 输出，应该看到：
     ```
     [Auto Login] Checking saved credentials: {hasUser: true, hasToken: true, rememberMe: true, username: "admin"}
     ```
   - 应该自动进入主界面，不需要再次登录

## 调试日志说明

### 登录时的日志
```
[Auth] Saving auth data: {username: "admin", rememberMe: true, hasToken: true}
```

### 启动时的日志
```
[Auto Login] Checking saved credentials: {hasUser: true, hasToken: true, rememberMe: true, username: "admin"}
```

## 常见问题排查

### 问题 1：localStorage 没有保存数据
**症状**：Console 中看到 `null`

**可能原因**：
- localStorage 被浏览器清理策略清除
- Electron userData 路径权限问题

**解决方案**：
```javascript
// 在 Console 中手动测试 localStorage
localStorage.setItem('test', 'hello')
console.log(localStorage.getItem('test')) // 应该输出 'hello'
```

### 问题 2：有数据但不自动登录
**症状**：Console 显示 `hasUser: true, hasToken: true` 但还是显示登录页面

**可能原因**：
- `rememberMe` 为 `false`
- `isLoading` 状态没有正确更新

**解决方案**：
- 检查 Console 输出的 `rememberMe` 值
- 在登录时确保勾选了"记住登录状态"

### 问题 3：API 验证失败
**症状**：看到警告 `Failed to refresh user info`

**说明**：这是正常的！新版本已经改为：
- 即使 API 验证失败，也会继续使用缓存的登录信息
- 只是在后台尝试刷新，失败不影响自动登录

## localStorage 数据位置

Electron 的 localStorage 数据保存在：
```
Windows: %APPDATA%\desktop\Local Storage\leveldb\
macOS: ~/Library/Application Support/desktop/Local Storage/leveldb/
Linux: ~/.config/desktop/Local Storage/leveldb/
```

## 手动验证数据持久化

打开开发者工具，运行：
```javascript
// 查看所有保存的键
Object.keys(localStorage)

// 查看所有数据
for (let i = 0; i < localStorage.length; i++) {
  const key = localStorage.key(i);
  console.log(key, ':', localStorage.getItem(key));
}
```
