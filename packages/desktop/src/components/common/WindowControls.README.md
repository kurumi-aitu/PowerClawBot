# WindowControls 组件使用文档

## 简介

`WindowControls` 组件提供了窗口控制功能（最小化、最大化、关闭），支持 macOS 和 Windows 两种视觉风格。

## 功能特性

- ✅ 最小化窗口
- ✅ 最大化/还原窗口
- ✅ 关闭窗口
- ✅ macOS 风格（三个彩色圆点）
- ✅ Windows 风格（右侧图标按钮）
- ✅ 支持国际化
- ✅ Hover 时显示图标提示
- ✅ 无障碍支持（aria-label）

## 基础使用

### macOS 风格

```tsx
import WindowControls from '@/components/common/WindowControls';

function MyComponent() {
  return (
    <div className="titlebar">
      <WindowControls style="macos" />
    </div>
  );
}
```

### Windows 风格

```tsx
import WindowControls from '@/components/common/WindowControls';

function MyComponent() {
  return (
    <div className="titlebar">
      <WindowControls style="windows" />
    </div>
  );
}
```

## Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| style | `'macos' \| 'windows'` | `'macos'` | 控制按钮的视觉风格 |
| className | `string` | `''` | 额外的 CSS 类名 |

## 样式定制

### macOS 风格定制

```tsx
<WindowControls 
  style="macos" 
  className="mr-4 opacity-90 hover:opacity-100 transition-opacity" 
/>
```

macOS 风格特点：
- 三个圆点：红色（关闭）、黄色（最小化）、绿色（最大化）
- Hover 时显示操作图标
- 适合放在左侧

### Windows 风格定制

```tsx
<WindowControls 
  style="windows" 
  className="ml-auto" 
/>
```

Windows 风格特点：
- 三个图标按钮：横线（最小化）、方框（最大化）、叉号（关闭）
- 关闭按钮 Hover 时变红色
- 适合放在右侧

## 完整示例

### 在顶部状态栏中使用

```tsx
import React from 'react';
import WindowControls from '@/components/common/WindowControls';

export default function TopBar() {
  return (
    <div 
      className="h-12 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between px-4"
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* 左侧 - macOS 风格 */}
      <div 
        className="flex items-center gap-4"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <WindowControls style="macos" className="mr-3" />
        <div className="text-sm font-medium">我的应用</div>
      </div>

      {/* 右侧 - 其他内容 */}
      <div 
        className="flex items-center gap-4"
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
      >
        <span>用户信息</span>
      </div>
    </div>
  );
}
```

### 在自定义窗口中使用

```tsx
import React from 'react';
import WindowControls from '@/components/common/WindowControls';

export default function CustomWindow() {
  return (
    <div className="window">
      {/* 自定义标题栏 */}
      <div 
        className="custom-titlebar"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      >
        <div style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
          {/* Windows 风格，放在右侧 */}
          <WindowControls style="windows" />
        </div>
      </div>

      {/* 窗口内容 */}
      <div className="content">
        内容区域
      </div>
    </div>
  );
}
```

## 自定义窗口控制

如果需要完全自定义的控制，可以直接使用底层 API：

```tsx
import { useState, useEffect } from 'react';
import { getCurrentWindow } from '@/background/Window';

function MyCustomControls() {
  const [window, setWindow] = useState(null);

  useEffect(() => {
    getCurrentWindow().then(setWindow);
  }, []);

  const handleMinimize = async () => {
    if (!window) return;
    await window.minimizeWindow();
  };

  const handleMaximize = async () => {
    if (!window) return;
    await window.maximizeWindow();
  };

  const handleClose = async () => {
    if (!window) return;
    await window.close();
  };

  return (
    <div>
      <button onClick={handleMinimize}>最小化</button>
      <button onClick={handleMaximize}>最大化</button>
      <button onClick={handleClose}>关闭</button>
    </div>
  );
}
```

## 技术实现

### 底层 API

组件直接使用 `@/background/Window` 提供的窗口控制 API：

```typescript
import { getCurrentWindow } from '@/background/Window';

const window = await getCurrentWindow();
await window.minimizeWindow();  // 最小化
await window.maximizeWindow();  // 最大化/还原
await window.close();            // 关闭
```

### 组件实现

组件内部直接调用 API，没有额外的抽象层：

```typescript
const [window, setWindow] = useState<IMainWindow | null>(null);

useEffect(() => {
  getCurrentWindow().then(setWindow);
}, []);

const handleMinimize = async () => {
  if (!window) return;
  await window.minimizeWindow();
};
```

## 注意事项

### 1. 拖拽区域设置

确保标题栏设置了正确的拖拽属性：

```tsx
// 标题栏可拖拽
<div style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
  {/* 控制按钮不可拖拽 */}
  <div style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
    <WindowControls />
  </div>
</div>
```

### 2. 无边框窗口

使用窗口控制按钮通常需要在 Electron 中设置无边框窗口：

```javascript
// electron/main.js
const win = new BrowserWindow({
  frame: false,  // 无边框
  titleBarStyle: 'hidden',  // 隐藏标题栏
  // ...
});
```

### 3. 国际化

组件支持国际化，确保在语言文件中定义了相关翻译：

```json
{
  "common": {
    "close": "关闭",
    "minimize": "最小化",
    "maximize": "最大化",
    "restore": "还原"
  }
}
```

## 样式变量

可以通过 CSS 变量自定义颜色：

```css
/* macOS 风格按钮颜色 */
.window-controls-macos {
  --color-close: rgb(239, 68, 68);      /* 红色 */
  --color-minimize: rgb(245, 158, 11);  /* 黄色 */
  --color-maximize: rgb(16, 185, 129);  /* 绿色 */
}
```

## 最佳实践

1. **macOS 风格** 适合放在左侧，配合应用名称
2. **Windows 风格** 适合放在右侧，与标题栏齐平
3. 确保控制按钮区域设置了 `WebkitAppRegion: 'no-drag'`
4. 为按钮添加 `title` 属性，提供 Hover 提示
5. 使用 `aria-label` 属性，提供无障碍支持

## 疑难解答

### 按钮点击无响应

检查是否正确设置了 `WebkitAppRegion: 'no-drag'`：

```tsx
<div style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}>
  <WindowControls />
</div>
```

### 窗口无法拖拽

检查标题栏是否设置了 `WebkitAppRegion: 'drag'`：

```tsx
<div style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}>
  {/* 标题栏内容 */}
</div>
```

### 最大化状态不准确

`isMaximized` 状态是组件内部维护的，如果窗口通过其他方式（如双击标题栏）改变了最大化状态，可能不同步。这是正常的，因为组件无法监听窗口的状态变化。

## 相关资源

- [IWindow 接口文档](../../background/IWindow.ts)
- [Window 实现文档](../../background/Window.ts)
- [background README](../../background/README.MD)
