# 统一弹窗系统设计文档

**日期**: 2026-04-22  
**项目**: Power Claw Bot Desktop  
**目标**: 为项目添加统一的基于前端的弹窗系统，替换所有原生 `alert()` 和 `confirm()` 调用

## 1. 背景与目标

### 1.1 当前问题

项目中大量使用原生浏览器弹窗（`alert()` 和 `confirm()`），存在以下问题：

1. **用户体验差**：原生弹窗样式无法自定义，与应用整体设计不协调
2. **功能受限**：无法支持亮色/暗色主题切换
3. **阻塞性强**：原生弹窗会完全阻塞 UI 渲染和交互
4. **无法适配国际化**：原生弹窗按钮文本依赖浏览器语言，无法使用应用的国际化系统

**影响范围**：
- `AgentsView.tsx`: 6 处 `alert()` + 1 处 `confirm()`
- `ModelsView.tsx`: 10 处 `alert()` + 1 处 `confirm()`
- `TeamsView.tsx`: 5 处 `alert()` + 1 处 `confirm()`
- `SettingsView.tsx`: 2 处 `alert()`
- `LoginView.tsx`: 未详查，预计有 alert 使用

### 1.2 目标

创建一套统一的弹窗系统，满足以下要求：

- 完全替换所有原生 `alert()` 和 `confirm()` 调用
- 支持亮色/暗色主题自动切换
- 提供现代化的 UI 设计和流畅的动画效果
- 提供简洁易用的 API
- 支持国际化
- 保持类型安全（TypeScript）

## 2. 架构设计

### 2.1 整体架构

采用**混合方案**：针对不同场景使用不同类型的弹窗

```
统一弹窗系统
├── Toast 通知系统（非阻塞式）
│   ├── 成功提示（success）
│   ├── 错误提示（error）
│   ├── 警告提示（warning）
│   └── 信息提示（info）
└── Modal 对话框系统（模态式）
    ├── 确认对话框（confirm）
    ├── 警告对话框（warning confirm）
    └── 危险操作对话框（danger confirm）
```

### 2.2 组件结构

```
src/components/common/
├── Toast/
│   ├── Toast.tsx              # 单个 Toast 组件
│   ├── ToastContainer.tsx     # Toast 容器，管理多个 Toast 的显示和堆叠
│   ├── ToastContext.tsx       # Toast 的 React Context
│   └── useToast.ts            # Toast Hook API，供业务代码调用
├── Modal/
│   ├── Modal.tsx              # 通用模态对话框组件
│   ├── ConfirmModal.tsx       # 确认对话框（Modal 的预设变体）
│   ├── ModalContext.tsx       # Modal 的 React Context
│   └── useModal.ts            # Modal Hook API，供业务代码调用
└── DialogProvider.tsx         # 全局弹窗 Provider，统一管理 Toast 和 Modal
```

### 2.3 状态管理

使用 React Context API 进行全局状态管理：

- `ToastContext`: 管理所有 Toast 的状态（当前显示的 Toast 队列）
- `ModalContext`: 管理当前显示的 Modal 状态
- `DialogProvider`: 在应用根组件包裹，提供 Toast 和 Modal 上下文

## 3. Toast 通知系统

### 3.1 使用场景

Toast 用于**非阻塞式通知**，适合以下场景：

- 操作成功提示（如：保存成功、删除成功）
- 操作失败提示（如：保存失败、网络错误）
- 警告信息（如：必填项未填写、参数验证失败）
- 一般信息提示

**替换规则**：所有 `alert()` 调用都替换为 Toast

### 3.2 视觉设计

**位置与布局**：
- 固定位置：屏幕右上角
- 距离顶部：16px
- 距离右侧：16px
- 多个 Toast 垂直堆叠，间距 12px
- 最多同时显示 5 个，超出则移除最早的

**尺寸**：
- 最小宽度：320px
- 最大宽度：400px
- 高度：根据内容自适应，最小 56px

**样式规范**：

```typescript
基础样式：
- 背景：亮色 bg-white / 暗色 bg-zinc-900
- 边框：border border-zinc-200 dark:border-zinc-700
- 阴影：shadow-lg
- 圆角：rounded-lg (8px)
- 内边距：px-4 py-3

左侧色条（区分类型）：
- 宽度：4px
- Success: bg-green-500
- Error: bg-red-500
- Warning: bg-amber-500
- Info: bg-blue-500

图标：
- Success: CheckCircle (lucide-react) - text-green-600 dark:text-green-400
- Error: XCircle - text-red-600 dark:text-red-400
- Warning: AlertCircle - text-amber-600 dark:text-amber-400
- Info: Info - text-blue-600 dark:text-blue-400

文本：
- 标题（可选）：text-sm font-semibold text-zinc-900 dark:text-zinc-100
- 内容：text-sm text-zinc-700 dark:text-zinc-300

关闭按钮：
- 位置：右上角
- 图标：X (lucide-react) - w-4 h-4
- 颜色：text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200
```

**动画**：
- 入场：从右侧滑入 + 淡入（200ms ease-out）
- 出场：淡出（150ms ease-in）
- 自动消失时间：
  - Success: 3000ms
  - Error: 5000ms
  - Warning: 4000ms
  - Info: 3000ms

### 3.3 API 设计

```typescript
// Toast Hook API
const toast = useToast();

// 基础用法
toast.success(message: string);
toast.error(message: string);
toast.warning(message: string);
toast.info(message: string);

// 高级用法（带标题和自定义持续时间）
toast.success(message: string, options?: {
  title?: string;
  duration?: number;
  onClose?: () => void;
});

// 示例
toast.success('保存成功');
toast.error('保存失败', { title: '错误', duration: 5000 });
```

### 3.4 数据结构

```typescript
interface Toast {
  id: string;                    // 唯一标识
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;               // 主要消息内容
  title?: string;                // 可选标题
  duration: number;              // 显示持续时间（ms）
  onClose?: () => void;          // 关闭回调
  createdAt: number;             // 创建时间戳
}

interface ToastContextValue {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id' | 'createdAt'>) => void;
  removeToast: (id: string) => void;
}
```

## 4. Modal 对话框系统

### 4.1 使用场景

Modal 用于**模态式对话框**，适合需要用户明确决策的场景：

- 删除确认（危险操作）
- 重要配置变更确认
- 需要用户明确同意的操作

**替换规则**：所有 `confirm()` 调用都替换为 Modal

### 4.2 视觉设计

**遮罩层**：
- 全屏覆盖
- 背景：bg-black/50（半透明黑色）
- 点击遮罩：默认可关闭对话框（可配置）

**对话框**：
- 位置：屏幕正中央（水平和垂直居中）
- 宽度：默认 480px，可自定义
- 最大高度：80vh，内容超出则滚动

**样式规范**：

```typescript
对话框容器：
- 背景：bg-white dark:bg-zinc-900
- 边框：border border-zinc-200 dark:border-zinc-800
- 阴影：shadow-2xl
- 圆角：rounded-xl (12px)

头部：
- 内边距：px-6 pt-6 pb-4
- 图标（可选）：根据类型显示不同图标
  - Info: HelpCircle - text-blue-500
  - Warning: AlertTriangle - text-amber-500
  - Danger: AlertCircle - text-red-500
- 标题：text-lg font-semibold text-zinc-900 dark:text-zinc-100
- 关闭按钮：右上角 X 图标

内容区：
- 内边距：px-6 pb-4
- 文本：text-sm text-zinc-700 dark:text-zinc-300
- 支持自定义 React 节点

底部按钮区：
- 内边距：px-6 pb-6
- 布局：flex justify-end gap-3
- 按钮顺序：取消按钮在左，确认按钮在右

按钮样式：
取消按钮：
  - bg-zinc-200 dark:bg-zinc-800
  - text-zinc-700 dark:text-zinc-300
  - hover:bg-zinc-300 dark:hover:bg-zinc-700

确认按钮（根据类型）：
  - Info: bg-indigo-600 hover:bg-indigo-700 text-white
  - Warning: bg-amber-600 hover:bg-amber-700 text-white
  - Danger: bg-red-600 hover:bg-red-700 text-white
```

**动画**：
- 遮罩：淡入（200ms ease-out）
- 对话框：缩放淡入（scale 0.95 → 1.0，同时 opacity 0 → 1，200ms ease-out）
- 关闭：淡出（150ms ease-in）

### 4.3 API 设计

```typescript
// Modal Hook API
const modal = useModal();

// 确认对话框（返回 Promise<boolean>）
const confirmed = await modal.confirm({
  title: string;                           // 标题
  message: string | React.ReactNode;       // 消息内容
  confirmText?: string;                    // 确认按钮文本，默认 "确认"
  cancelText?: string;                     // 取消按钮文本，默认 "取消"
  type?: 'info' | 'warning' | 'danger';   // 类型，默认 'info'
  closeOnClickOutside?: boolean;           // 点击遮罩是否关闭，默认 true
});

if (confirmed) {
  // 用户点击了确认
} else {
  // 用户点击了取消或关闭
}

// 示例
const confirmed = await modal.confirm({
  title: '删除确认',
  message: `确定要删除 Agent "${agentName}" 吗？此操作无法撤销。`,
  confirmText: '删除',
  cancelText: '取消',
  type: 'danger'
});
```

### 4.4 数据结构

```typescript
interface ModalConfig {
  title: string;
  message: string | React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  type?: 'info' | 'warning' | 'danger';
  closeOnClickOutside?: boolean;
}

interface ModalContextValue {
  confirm: (config: ModalConfig) => Promise<boolean>;
}

// 内部状态
interface ModalState {
  isOpen: boolean;
  config: ModalConfig | null;
  resolve: ((value: boolean) => void) | null;
}
```

## 5. 集成与使用

### 5.1 应用根组件集成

在 `App.tsx` 中添加 `DialogProvider`：

```tsx
import { DialogProvider } from '@/components/common/DialogProvider';

function App() {
  return (
    <DialogProvider>
      {/* 现有应用内容 */}
    </DialogProvider>
  );
}
```

### 5.2 业务代码中使用

**替换 alert() 示例**：

```typescript
// 之前
alert(t('common.saveSuccess'));

// 之后
import { useToast } from '@/components/common/Toast/useToast';

const toast = useToast();
toast.success(t('common.saveSuccess'));
```

**替换 confirm() 示例**：

```typescript
// 之前
if (!window.confirm(t('agents.deleteConfirm', { name: agent.name }))) {
  return;
}
// 执行删除...

// 之后
import { useModal } from '@/components/common/Modal/useModal';

const modal = useModal();
const confirmed = await modal.confirm({
  title: t('agents.deleteTitle'),
  message: t('agents.deleteConfirm', { name: agent.name }),
  confirmText: t('common.delete'),
  cancelText: t('common.cancel'),
  type: 'danger'
});

if (!confirmed) return;
// 执行删除...
```

### 5.3 迁移清单

需要修改的文件：
1. `src/components/views/AgentsView.tsx` - 7 处替换
2. `src/components/views/ModelsView.tsx` - 11 处替换
3. `src/components/views/TeamsView.tsx` - 6 处替换
4. `src/components/views/SettingsView.tsx` - 2 处替换
5. `src/components/views/LoginView.tsx` - 待搜索确认

## 6. 国际化支持

### 6.1 新增国际化键值

需要在 `locales/zh-CN.json` 和 `locales/en-US.json` 中添加：

```json
{
  "dialog": {
    "confirm": "确认",
    "cancel": "取消",
    "close": "关闭",
    "delete": "删除",
    "deleteTitle": "删除确认",
    "ok": "好的"
  }
}
```

### 6.2 业务代码国际化

各 View 组件中现有的提示文本已经使用了国际化（`t('common.saveSuccess')` 等），无需修改，直接复用即可。

## 7. 技术实现细节

### 7.1 TypeScript 类型安全

所有组件和 Hook 都有完整的 TypeScript 类型定义，确保编译时类型检查。

### 7.2 性能优化

- **Toast 队列管理**：限制同时显示的 Toast 数量（最多 5 个），超出则自动移除最早的
- **动画性能**：使用 CSS `transform` 和 `opacity` 进行动画，避免触发 reflow
- **Context 优化**：使用 `useMemo` 和 `useCallback` 避免不必要的重渲染
- **Portal 渲染**：使用 React Portal 将弹窗渲染到 body 根节点，避免 z-index 层级问题

### 7.3 可访问性（Accessibility）

- **键盘支持**：
  - Modal 打开时自动聚焦到确认按钮
  - ESC 键关闭 Modal
  - Tab 键在按钮间切换
- **ARIA 属性**：
  - Toast: `role="alert"` `aria-live="polite"`
  - Modal: `role="dialog"` `aria-modal="true"` `aria-labelledby` `aria-describedby`
- **焦点管理**：Modal 关闭后恢复之前的焦点位置

### 7.4 边界情况处理

- **快速连续触发**：Toast 会排队显示，不会重叠
- **Modal 嵌套**：同时只能打开一个 Modal
- **异步操作中的 Modal**：Promise 机制确保等待用户响应
- **组件卸载**：Toast 和 Modal 正确清理定时器和事件监听

## 8. 测试策略

### 8.1 单元测试

- Toast 组件显示和自动消失
- Modal 确认和取消行为
- 多个 Toast 堆叠显示
- 键盘交互（ESC 关闭）

### 8.2 集成测试

- 在各 View 组件中测试替换后的功能
- 亮色/暗色主题切换时的样式正确性
- 国际化文本显示

### 8.3 手动测试清单

- [ ] Toast 的四种类型（success/error/warning/info）显示正确
- [ ] Toast 自动消失计时正确
- [ ] Toast 手动关闭功能正常
- [ ] 多个 Toast 堆叠显示和移除动画流畅
- [ ] Modal 确认对话框显示正确
- [ ] Modal 确认/取消按钮功能正常
- [ ] Modal ESC 键关闭功能正常
- [ ] Modal 点击遮罩关闭功能正常
- [ ] 亮色主题下所有弹窗样式正确
- [ ] 暗色主题下所有弹窗样式正确
- [ ] 主题切换时弹窗样式实时更新
- [ ] 所有被替换的 alert/confirm 场景功能正常

## 9. 实施计划

### Phase 1: 基础组件开发
1. 创建 Toast 组件及其 Context 和 Hook
2. 创建 Modal 组件及其 Context 和 Hook
3. 创建 DialogProvider 统一管理

### Phase 2: 集成与测试
1. 在 App.tsx 中集成 DialogProvider
2. 添加国际化文本
3. 单元测试和基础功能测试

### Phase 3: 业务代码迁移
1. 替换 AgentsView 中的 alert/confirm
2. 替换 ModelsView 中的 alert/confirm
3. 替换 TeamsView 中的 alert/confirm
4. 替换 SettingsView 中的 alert/confirm
5. 替换 LoginView 中的 alert/confirm（如有）

### Phase 4: 验证与优化
1. 全面回归测试
2. 性能优化和动画调优
3. 可访问性测试和改进

## 10. 风险与缓解

### 10.1 风险

1. **异步 API 变化**：从同步的 `confirm()` 改为异步的 `modal.confirm()`，可能需要重构部分业务逻辑
2. **动画性能**：在低端设备上动画可能不流畅
3. **主题切换延迟**：Tailwind dark mode 依赖 class 切换，可能有短暂闪烁

### 10.2 缓解措施

1. **异步改造**：使用 async/await 语法，代码改动最小化
2. **性能优化**：使用 CSS transforms，避免复杂动画，提供禁用动画选项
3. **主题切换**：使用 CSS variables 替代 Tailwind dark mode classes（如需要）

## 11. 后续扩展

可选的未来增强功能：

- **Toast 位置可配置**：支持顶部中央、底部等其他位置
- **Modal 尺寸变体**：支持 small/medium/large 等预设尺寸
- **自定义 Modal 内容**：支持完全自定义的 Modal 内容（不仅限于确认对话框）
- **Toast 操作按钮**：Toast 中支持添加操作按钮（如"撤销"）
- **声音提示**：可选的提示音效
- **移动端适配**：响应式设计，在小屏幕上优化显示

---

**设计完成日期**: 2026-04-22  
**设计审查**: 待用户确认
