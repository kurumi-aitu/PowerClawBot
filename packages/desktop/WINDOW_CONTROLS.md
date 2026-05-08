# 窗口控制按钮说明

## 📍 位置
左上角的三个圆形按钮（macOS 风格）

## 🎨 按钮布局（从左到右）

```
🔴 🟡 🟢
```

### 1. 🔴 红色按钮 - 关闭窗口
- **功能**: 关闭应用程序窗口
- **快捷键**: 无（可通过 Alt+F4 / Cmd+Q）
- **行为**: 完全退出应用

### 2. 🟡 黄色按钮 - 最小化
- **功能**: 最小化窗口到任务栏
- **快捷键**: 无
- **行为**: 窗口隐藏到系统托盘/任务栏

### 3. 🟢 绿色按钮 - 最大化
- **功能**: 最大化/还原窗口
- **快捷键**: 无
- **行为**: 
  - 未最大化时：扩展到全屏
  - 已最大化时：还原到原始大小

## 🛠️ 技术实现

### 前端 (React)
位置: `src/components/layout/TopStatusBar.tsx`

```tsx
// 关闭
<button onClick={() => window.electronAPI?.closeWindow()} />

// 最小化
<button onClick={() => window.electronAPI?.minimizeWindow()} />

// 最大化/还原
<button onClick={() => window.electronAPI?.maximizeWindow()} />
```

### Electron 主进程
位置: `electron/main.ts`

```typescript
// IPC 事件处理
ipcMain.on('window-minimize', () => {
  win.minimize()
})

ipcMain.on('window-maximize', () => {
  if (win.isMaximized()) {
    win.unmaximize()
  } else {
    win.maximize()
  }
})

ipcMain.on('window-close', () => {
  win.close()
})
```

### 预加载脚本
位置: `electron/preload.ts`

```typescript
contextBridge.exposeInMainWorld('electronAPI', {
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  maximizeWindow: () => ipcRenderer.send('window-maximize'),
  closeWindow: () => ipcRenderer.send('window-close'),
  platform: process.platform,
})
```

## 🎯 交互效果

- **悬停效果**: 按钮颜色变亮
- **不透明度**: 默认 80%，悬停时 100%
- **过渡动画**: 颜色和不透明度都有平滑过渡
- **工具提示**: 鼠标悬停显示功能说明

## 🔒 安全性

- ✅ 使用 `contextBridge` 安全地暴露 API
- ✅ `contextIsolation: true` 确保隔离
- ✅ 只暴露必要的窗口控制功能
- ✅ 不暴露完整的 IPC 通信能力

## 🌍 国际化支持

按钮工具提示支持多语言：

**中文**:
- 关闭窗口
- 最小化
- 最大化

**English**:
- Close Window
- Minimize
- Maximize

## 🐛 故障排查

### 按钮点击无反应？

1. **检查 Electron 环境**
   ```bash
   # 确保在 Electron 环境中运行
   pnpm run electron:dev
   ```

2. **检查控制台**
   打开开发者工具查看是否有错误：
   ```javascript
   // 应该能看到 window.electronAPI 对象
   console.log(window.electronAPI)
   ```

3. **检查预加载脚本**
   确保 `vite.config.ts` 包含 preload 脚本配置

4. **重新构建**
   ```bash
   pnpm run build
   ```

### 按钮样式问题？

检查 Tailwind CSS 是否正确加载：
- 红色: `bg-red-500`
- 黄色: `bg-amber-500`
- 绿色: `bg-emerald-500`

## 📝 开发注意事项

1. **无边框窗口**: 必须设置 `frame: false` 才能使用自定义按钮
2. **拖拽区域**: 顶部状态栏设置为可拖拽 (`WebkitAppRegion: 'drag'`)
3. **按钮区域**: 按钮区域设置为不可拖拽 (`WebkitAppRegion: 'no-drag'`)

## 🎨 自定义样式

如需修改按钮样式，编辑 `TopStatusBar.tsx`:

```tsx
// 修改按钮大小
className="w-4 h-4"  // 默认 w-3 h-3

// 修改按钮颜色
className="bg-red-600"  // 更深的红色

// 修改间距
className="gap-3"  // 默认 gap-2
```

## 🚀 未来增强

- [ ] 双击标题栏最大化/还原
- [ ] 右键菜单（最小化、最大化、关闭）
- [ ] Windows 风格按钮（可选）
- [ ] 自定义窗口控制主题
- [ ] 动画效果增强

---

**当前状态**: ✅ 完全实现并测试通过
