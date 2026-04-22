# 统一弹窗系统使用指南

## 概述

项目提供了统一的弹窗系统，包括 Toast 通知和 Modal 对话框，用于替代原生的 `alert()` 和 `confirm()`。

## Toast 通知

### 基本用法

```typescript
import { useToast } from '@/components/common/Toast/useToast';

function MyComponent() {
  const toast = useToast();

  const handleSuccess = () => {
    toast.success('操作成功');
  };

  const handleError = () => {
    toast.error('操作失败');
  };

  const handleWarning = () => {
    toast.warning('请注意');
  };

  const handleInfo = () => {
    toast.info('提示信息');
  };
}
```

### 高级用法

```typescript
// 带标题
toast.success('数据已保存', { title: '成功' });

// 自定义持续时间（毫秒）
toast.error('保存失败', { duration: 10000 });

// 关闭回调
toast.info('正在处理...', {
  onClose: () => {
    console.log('Toast 已关闭');
  },
});
```

### Toast 类型特性

- **success**: 绿色主题，默认 3 秒自动关闭
- **error**: 红色主题，默认 5 秒自动关闭
- **warning**: 黄色主题，默认 4 秒自动关闭
- **info**: 蓝色主题，默认 3 秒自动关闭

### Toast 特性

- 显示在屏幕右上角
- 支持多个 Toast 堆叠显示（最多 5 个）
- 自动淡入淡出动画
- 可手动点击关闭按钮
- 自适应亮色/暗色主题

## Modal 对话框

### 基本用法

```typescript
import { useModal } from '@/components/common/Modal/useModal';

function MyComponent() {
  const modal = useModal();

  const handleDelete = async () => {
    const confirmed = await modal.confirm({
      title: '删除确认',
      message: '确定要删除这条记录吗？',
      confirmText: '删除',
      cancelText: '取消',
      type: 'danger',
    });

    if (confirmed) {
      // 执行删除操作
    }
  };
}
```

### Modal 类型

- **info**: 普通信息（蓝色图标和确认按钮）
- **warning**: 警告信息（黄色图标和确认按钮）
- **danger**: 危险操作（红色图标和确认按钮）

### 自定义配置

```typescript
const confirmed = await modal.confirm({
  title: '重要操作',
  message: '这是一个重要操作的描述',
  confirmText: '继续',
  cancelText: '返回',
  type: 'warning',
  closeOnClickOutside: false, // 禁止点击遮罩关闭
});
```

### 复杂消息内容

Modal 的 message 属性支持 React 节点：

```typescript
const confirmed = await modal.confirm({
  title: '删除多个项目',
  message: (
    <div>
      <p>即将删除以下项目：</p>
      <ul className="list-disc ml-4 mt-2">
        <li>项目 A</li>
        <li>项目 B</li>
        <li>项目 C</li>
      </ul>
      <p className="mt-2 text-red-600">此操作不可撤销！</p>
    </div>
  ),
  confirmText: '确认删除',
  cancelText: '取消',
  type: 'danger',
});
```

### Modal 特性

- 显示在屏幕中央
- 半透明背景遮罩
- 按 ESC 键可关闭
- 点击遮罩可关闭（可配置）
- 自动焦点管理（打开时聚焦确认按钮，关闭时恢复原焦点）
- 阻止背景滚动
- 缩放和淡入动画
- 自适应亮色/暗色主题

## 国际化支持

使用 `useT()` hook 配合国际化键：

```typescript
import { useT } from '@/context/LanguageContext';

const t = useT();

toast.success(t('common.saveSuccess'));

const confirmed = await modal.confirm({
  title: t('dialog.deleteTitle'),
  message: t('agents.deleteConfirm', { name: agentName }),
  confirmText: t('dialog.delete'),
  cancelText: t('dialog.cancel'),
  type: 'danger',
});
```

### 可用的国际化键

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

## 最佳实践

### 1. 选择合适的 Toast 类型

- 成功操作 → `toast.success()`
- 错误提示 → `toast.error()`
- 警告信息 → `toast.warning()`
- 普通信息 → `toast.info()`

### 2. 确认对话框的类型选择

- 删除操作 → `type: 'danger'`
- 警告操作 → `type: 'warning'`
- 普通确认 → `type: 'info'`

### 3. 异步处理

Modal 的 `confirm()` 返回 Promise，使用 `await` 等待用户响应：

```typescript
// ✅ 推荐：使用 async/await
const handleDelete = async () => {
  const confirmed = await modal.confirm({ ... });
  if (confirmed) {
    // 执行删除
  }
};

// ✅ 或使用 .then()
const handleDelete = () => {
  modal.confirm({ ... }).then((confirmed) => {
    if (confirmed) {
      // 执行删除
    }
  });
};
```

### 4. 错误消息处理

对于 API 错误，优先显示服务器返回的错误信息：

```typescript
try {
  await api.deleteAgent(id);
  toast.success(t('common.deleteSuccess'));
} catch (error: any) {
  toast.error(error?.response?.data?.error || t('common.error'));
}
```

### 5. Toast 持续时间建议

- 成功消息：3秒（默认）
- 错误消息：5秒（默认）
- 重要信息可以自定义更长时间：

```typescript
toast.error('严重错误，请联系管理员', { duration: 10000 });
```

### 6. 表单验证警告

对于表单验证错误，使用 `warning` 类型：

```typescript
if (!formData.name) {
  toast.warning(t('validation.nameRequired'));
  return;
}
```

### 7. 危险操作确认

对于不可逆的危险操作，始终使用确认对话框：

```typescript
// ✅ 推荐
const confirmed = await modal.confirm({
  title: t('dialog.deleteTitle'),
  message: t('agents.deleteConfirm', { name: agent.name }),
  confirmText: t('dialog.delete'),
  cancelText: t('dialog.cancel'),
  type: 'danger',
});

if (!confirmed) return;

// 执行删除...
```

### 8. 禁用遮罩关闭

对于重要决策，可以禁用点击遮罩关闭：

```typescript
const confirmed = await modal.confirm({
  title: '重要操作',
  message: '此操作将影响所有用户，确认继续？',
  type: 'danger',
  closeOnClickOutside: false, // 只能通过按钮关闭
});
```

## 主题支持

Toast 和 Modal 自动跟随应用的亮色/暗色主题，无需额外配置。组件使用 Tailwind CSS 的 `dark:` 变体实现暗色模式样式。

## 可访问性

弹窗系统遵循 WCAG 2.1 可访问性标准：

- **ARIA 属性**: Toast 使用 `role="alert"` 和 `aria-live="polite"`，Modal 使用 `role="dialog"` 和 `aria-modal="true"`
- **键盘操作**: Modal 支持 ESC 键关闭
- **焦点管理**: Modal 打开时自动聚焦确认按钮，关闭时恢复原焦点
- **屏幕阅读器**: 所有交互元素都有适当的 ARIA 标签

## 技术实现

### 架构

- 基于 React Context API
- 使用 React Portal 渲染到 body
- TypeScript 类型安全
- 支持 Promise-based API

### 文件结构

```
src/components/common/
├── Toast/
│   ├── Toast.tsx              # 单个 Toast 组件
│   ├── ToastContainer.tsx     # Toast 容器管理器
│   ├── ToastContext.tsx       # Toast Context 和 Provider
│   └── useToast.ts            # Toast Hook API
├── Modal/
│   ├── Modal.tsx              # Modal 基础组件
│   ├── ConfirmModal.tsx       # 确认对话框变体
│   ├── ModalContext.tsx       # Modal Context 和 Provider
│   └── useModal.ts            # Modal Hook API
└── DialogProvider.tsx         # 全局 Dialog Provider
```

### 集成到应用

DialogProvider 已经集成到 App.tsx 的 Provider 链中，全局可用。

## 迁移指南

### 从 alert() 迁移到 Toast

```typescript
// ❌ 旧代码
alert('保存成功');

// ✅ 新代码
toast.success(t('common.saveSuccess'));
```

### 从 confirm() 迁移到 Modal

```typescript
// ❌ 旧代码
if (!window.confirm('确定删除吗？')) {
  return;
}
// 执行删除...

// ✅ 新代码
const confirmed = await modal.confirm({
  title: t('dialog.deleteTitle'),
  message: '确定删除吗？',
  confirmText: t('dialog.delete'),
  cancelText: t('dialog.cancel'),
  type: 'danger',
});

if (!confirmed) return;
// 执行删除...
```

## 常见问题

### Q: Toast 不显示？

A: 确保 DialogProvider 已经包裹在组件树的根部（App.tsx）。

### Q: Modal 的 confirm 没有等待用户响应？

A: 确保使用 `await` 关键字或 `.then()` 处理返回的 Promise。

### Q: 如何自定义 Toast 样式？

A: 当前系统使用固定样式以保持一致性。如需自定义，可以修改 `Toast.tsx` 中的 Tailwind 类名。

### Q: 可以同时显示多少个 Toast？

A: 最多同时显示 5 个 Toast。超过限制时，最早的 Toast 会被移除。

### Q: Modal 支持嵌套吗？

A: 当前实现不支持嵌套 Modal。如果需要，请等待第一个 Modal 关闭后再打开新的。
