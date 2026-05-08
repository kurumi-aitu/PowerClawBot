# 主题迁移指南

## 已完成的组件

✅ **TopStatusBar** - 顶部状态栏  
✅ **MainLayout** - 主布局容器  
✅ **SideNavigation** - 侧边导航栏  
✅ **ChatView** - 聊天视图  
✅ **ChatInput** - 聊天输入框  

## 颜色替换规则

将所有硬编码的暗色样式添加 `dark:` 前缀，并为亮色主题添加对应样式：

### 背景色

```tsx
// 之前
className="bg-zinc-950"
className="bg-zinc-900"
className="bg-zinc-800"

// 之后
className="bg-zinc-100 dark:bg-zinc-950"
className="bg-zinc-200 dark:bg-zinc-900"
className="bg-zinc-300 dark:bg-zinc-800"
```

### 文字颜色

```tsx
// 之前
className="text-zinc-300"
className="text-zinc-400"
className="text-zinc-500"

// 之后
className="text-zinc-700 dark:text-zinc-300"
className="text-zinc-600 dark:text-zinc-400"
className="text-zinc-500 dark:text-zinc-500"
```

### 边框颜色

```tsx
// 之前
className="border-zinc-800"
className="border-zinc-700"

// 之后
className="border-zinc-300 dark:border-zinc-800"
className="border-zinc-400 dark:border-zinc-700"
```

### Hover 状态

```tsx
// 之前
className="hover:bg-zinc-800 hover:text-zinc-200"

// 之后
className="hover:bg-zinc-200 dark:hover:bg-zinc-800 hover:text-zinc-800 dark:hover:text-zinc-200"
```

### 强调色（保持不变）

```tsx
// indigo, emerald, red 等颜色通常不需要改变
className="text-indigo-400"  // 可保持
className="bg-indigo-600"    // 可保持
```

## 常见模式

### 1. 卡片/面板

```tsx
className="bg-zinc-100 dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-800"
```

### 2. 输入框

```tsx
className="bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border-zinc-300 dark:border-zinc-800"
```

### 3. 按钮（未激活）

```tsx
className="bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-700"
```

### 4. 按钮（激活/选中）

```tsx
className="bg-indigo-100 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/20"
```

## 待迁移的组件

以下组件仍需要添加主题支持：

### 高优先级
- [ ] **DashboardView** - 数据总览
- [ ] **SettingsView** - 设置页面
- [ ] **JobTimelineView** - 任务详情

### 中优先级
- [ ] **AgentsView** - 智能体库
- [ ] **SkillsView** - 技能引擎
- [ ] **MCPToolsView** - MCP 工具
- [ ] **TeamsView** - 团队编排
- [ ] **LogsView** - 系统日志

### 低优先级
- [ ] 各种小组件和模态框

## 批量替换建议

可以使用 VS Code 的正则替换功能：

### 1. 背景色
查找: `className="([^"]*?)bg-zinc-950([^"]*?)"`  
替换: `className="$1bg-zinc-100 dark:bg-zinc-950$2"`

### 2. 文字颜色
查找: `className="([^"]*?)text-zinc-300([^"]*?)"`  
替换: `className="$1text-zinc-700 dark:text-zinc-300$2"`

### 3. 边框颜色
查找: `className="([^"]*?)border-zinc-800([^"]*?)"`  
替换: `className="$1border-zinc-300 dark:border-zinc-800$2"`

## 测试清单

在添加主题支持后，确保测试：

- [ ] 暗色主题显示正常
- [ ] 亮色主题显示正常
- [ ] 主题切换平滑过渡
- [ ] Hover 状态正确
- [ ] 文字可读性良好
- [ ] 边框清晰可见
- [ ] 强调色对比度足够

## 注意事项

1. **不要移除 `dark:` 前缀前的默认样式**
   ```tsx
   // ❌ 错误
   className="dark:bg-zinc-950"
   
   // ✅ 正确
   className="bg-zinc-100 dark:bg-zinc-950"
   ```

2. **保持一致性**
   - 同类元素使用相同的颜色深度
   - 卡片背景通常是 `zinc-100/zinc-900`
   - 输入框背景通常是 `zinc-50/zinc-900`

3. **测试可读性**
   - 确保亮色主题下文字清晰
   - 确保边框在两种主题下都可见

4. **特殊颜色保持不变**
   - 成功/错误/警告色（green, red, yellow）
   - 品牌色（indigo, purple）
   - 这些颜色在两种主题下通常保持一致
