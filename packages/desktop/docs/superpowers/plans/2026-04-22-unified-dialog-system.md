# 统一弹窗系统实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 创建统一的弹窗系统（Toast + Modal），替换所有原生 alert/confirm 调用

**Architecture:** 基于 React Context 的双系统架构。Toast 系统管理右上角非阻塞通知队列，Modal 系统管理中央模态确认对话框。通过 DialogProvider 统一管理，使用 Portal 渲染到 body 根节点。

**Tech Stack:** React 18, TypeScript, Tailwind CSS, lucide-react, React Portal

---

## 文件结构

**新建文件：**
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

**修改文件：**
```
src/App.tsx                                    # 添加 DialogProvider
src/locales/zh-CN.json                         # 添加对话框国际化
src/locales/en-US.json                         # 添加对话框国际化
src/components/views/AgentsView.tsx            # 替换 alert/confirm (7处)
src/components/views/ModelsView.tsx            # 替换 alert/confirm (11处)
src/components/views/TeamsView.tsx             # 替换 alert/confirm (6处)
src/components/views/SettingsView.tsx          # 替换 alert (2处)
```

---

## Task 1: Toast 类型定义和 Context

**Files:**
- Create: `src/components/common/Toast/ToastContext.tsx`

- [ ] **Step 1: 创建 Toast 类型定义和 Context**

创建 `src/components/common/Toast/ToastContext.tsx`:

```typescript
import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  title?: string;
  duration?: number;
  onClose?: () => void;
}

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  title?: string;
  duration: number;
  onClose?: () => void;
  createdAt: number;
}

interface ToastContextValue {
  toasts: Toast[];
  addToast: (type: ToastType, message: string, options?: ToastOptions) => string;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const MAX_TOASTS = 5;

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 3000,
  error: 5000,
  warning: 4000,
  info: 3000,
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((type: ToastType, message: string, options?: ToastOptions): string => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const duration = options?.duration ?? DEFAULT_DURATIONS[type];
    
    const newToast: Toast = {
      id,
      type,
      message,
      title: options?.title,
      duration,
      onClose: options?.onClose,
      createdAt: Date.now(),
    };

    setToasts((prev) => {
      const updated = [...prev, newToast];
      // 限制最多显示 MAX_TOASTS 个
      if (updated.length > MAX_TOASTS) {
        return updated.slice(updated.length - MAX_TOASTS);
      }
      return updated;
    });

    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => {
      const toast = prev.find((t) => t.id === id);
      if (toast?.onClose) {
        toast.onClose();
      }
      return prev.filter((t) => t.id !== id);
    });
  }, []);

  const value = useMemo(
    () => ({
      toasts,
      addToast,
      removeToast,
    }),
    [toasts, addToast, removeToast]
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToastContext() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToastContext must be used within ToastProvider');
  }
  return context;
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Toast/ToastContext.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Toast/ToastContext.tsx
git commit -m "feat(toast): add Toast context and provider

- Define Toast types and interfaces
- Implement ToastProvider with queue management
- Limit max toasts to 5
- Support auto-dismiss with configurable duration"
```

---

## Task 2: Toast 组件

**Files:**
- Create: `src/components/common/Toast/Toast.tsx`

- [ ] **Step 1: 创建 Toast 组件**

创建 `src/components/common/Toast/Toast.tsx`:

```typescript
import React, { useEffect, useState } from 'react';
import { X, CheckCircle, XCircle, AlertCircle, Info } from 'lucide-react';
import type { Toast as ToastType } from './ToastContext';

interface ToastProps {
  toast: ToastType;
  onClose: (id: string) => void;
}

const TOAST_ICONS = {
  success: CheckCircle,
  error: XCircle,
  warning: AlertCircle,
  info: Info,
};

const TOAST_COLORS = {
  success: {
    border: 'border-l-green-500',
    icon: 'text-green-600 dark:text-green-400',
    bg: 'bg-white dark:bg-zinc-900',
  },
  error: {
    border: 'border-l-red-500',
    icon: 'text-red-600 dark:text-red-400',
    bg: 'bg-white dark:bg-zinc-900',
  },
  warning: {
    border: 'border-l-amber-500',
    icon: 'text-amber-600 dark:text-amber-400',
    bg: 'bg-white dark:bg-zinc-900',
  },
  info: {
    border: 'border-l-blue-500',
    icon: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-white dark:bg-zinc-900',
  },
};

export default function Toast({ toast, onClose }: ToastProps) {
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsExiting(true);
      setTimeout(() => onClose(toast.id), 150);
    }, toast.duration);

    return () => clearTimeout(timer);
  }, [toast.id, toast.duration, onClose]);

  const Icon = TOAST_ICONS[toast.type];
  const colors = TOAST_COLORS[toast.type];

  const handleClose = () => {
    setIsExiting(true);
    setTimeout(() => onClose(toast.id), 150);
  };

  return (
    <div
      role="alert"
      aria-live="polite"
      className={`
        min-w-[320px] max-w-[400px]
        ${colors.bg} ${colors.border}
        border border-zinc-200 dark:border-zinc-700
        border-l-4
        rounded-lg shadow-lg
        px-4 py-3
        flex items-start gap-3
        transition-all duration-200
        ${isExiting ? 'opacity-0 translate-x-2' : 'opacity-100 translate-x-0'}
      `}
      style={{
        animation: isExiting ? undefined : 'slideInRight 200ms ease-out',
      }}
    >
      <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${colors.icon}`} />
      
      <div className="flex-1 min-w-0">
        {toast.title && (
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
            {toast.title}
          </div>
        )}
        <div className="text-sm text-zinc-700 dark:text-zinc-300">
          {toast.message}
        </div>
      </div>

      <button
        onClick={handleClose}
        className="flex-shrink-0 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors"
        aria-label="关闭"
      >
        <X className="w-4 h-4" />
      </button>

      <style>{`
        @keyframes slideInRight {
          from {
            opacity: 0;
            transform: translateX(1rem);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `}</style>
    </div>
  );
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Toast/Toast.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Toast/Toast.tsx
git commit -m "feat(toast): add Toast component

- Implement individual Toast with auto-dismiss
- Add type-specific icons and colors
- Support light/dark themes
- Add slide-in and fade-out animations"
```

---

## Task 3: Toast 容器

**Files:**
- Create: `src/components/common/Toast/ToastContainer.tsx`

- [ ] **Step 1: 创建 Toast 容器组件**

创建 `src/components/common/Toast/ToastContainer.tsx`:

```typescript
import React from 'react';
import { createPortal } from 'react-dom';
import { useToastContext } from './ToastContext';
import Toast from './Toast';

export default function ToastContainer() {
  const { toasts, removeToast } = useToastContext();

  return createPortal(
    <div
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-3 pointer-events-none"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => (
        <div key={toast.id} className="pointer-events-auto">
          <Toast toast={toast} onClose={removeToast} />
        </div>
      ))}
    </div>,
    document.body
  );
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Toast/ToastContainer.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Toast/ToastContainer.tsx
git commit -m "feat(toast): add ToastContainer

- Render toasts in Portal to body
- Position at top-right corner
- Stack toasts vertically with gap
- Set high z-index to overlay all content"
```

---

## Task 4: Toast Hook API

**Files:**
- Create: `src/components/common/Toast/useToast.ts`

- [ ] **Step 1: 创建 useToast Hook**

创建 `src/components/common/Toast/useToast.ts`:

```typescript
import { useCallback } from 'react';
import { useToastContext, ToastOptions } from './ToastContext';

export function useToast() {
  const { addToast } = useToastContext();

  const success = useCallback(
    (message: string, options?: ToastOptions) => {
      return addToast('success', message, options);
    },
    [addToast]
  );

  const error = useCallback(
    (message: string, options?: ToastOptions) => {
      return addToast('error', message, options);
    },
    [addToast]
  );

  const warning = useCallback(
    (message: string, options?: ToastOptions) => {
      return addToast('warning', message, options);
    },
    [addToast]
  );

  const info = useCallback(
    (message: string, options?: ToastOptions) => {
      return addToast('info', message, options);
    },
    [addToast]
  );

  return {
    success,
    error,
    warning,
    info,
  };
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Toast/useToast.ts
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Toast/useToast.ts
git commit -m "feat(toast): add useToast hook API

- Provide simple API: success, error, warning, info
- Wrap ToastContext methods with type-specific helpers
- Return toast ID for manual dismissal if needed"
```

---

## Task 5: Modal 类型定义和 Context

**Files:**
- Create: `src/components/common/Modal/ModalContext.tsx`

- [ ] **Step 1: 创建 Modal 类型定义和 Context**

创建 `src/components/common/Modal/ModalContext.tsx`:

```typescript
import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';

export type ModalType = 'info' | 'warning' | 'danger';

export interface ModalConfig {
  title: string;
  message: string | React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  type?: ModalType;
  closeOnClickOutside?: boolean;
}

interface ModalState {
  isOpen: boolean;
  config: ModalConfig | null;
  resolve: ((value: boolean) => void) | null;
}

interface ModalContextValue {
  modalState: ModalState;
  confirm: (config: ModalConfig) => Promise<boolean>;
  closeModal: (result: boolean) => void;
}

const ModalContext = createContext<ModalContextValue | undefined>(undefined);

export function ModalProvider({ children }: { children: React.ReactNode }) {
  const [modalState, setModalState] = useState<ModalState>({
    isOpen: false,
    config: null,
    resolve: null,
  });

  const confirm = useCallback((config: ModalConfig): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setModalState({
        isOpen: true,
        config: {
          ...config,
          type: config.type ?? 'info',
          closeOnClickOutside: config.closeOnClickOutside ?? true,
        },
        resolve,
      });
    });
  }, []);

  const closeModal = useCallback((result: boolean) => {
    setModalState((prev) => {
      if (prev.resolve) {
        prev.resolve(result);
      }
      return {
        isOpen: false,
        config: null,
        resolve: null,
      };
    });
  }, []);

  const value = useMemo(
    () => ({
      modalState,
      confirm,
      closeModal,
    }),
    [modalState, confirm, closeModal]
  );

  return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
}

export function useModalContext() {
  const context = useContext(ModalContext);
  if (!context) {
    throw new Error('useModalContext must be used within ModalProvider');
  }
  return context;
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Modal/ModalContext.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Modal/ModalContext.tsx
git commit -m "feat(modal): add Modal context and provider

- Define Modal types and interfaces
- Implement promise-based confirm API
- Support info/warning/danger modal types
- Handle modal state and resolution"
```

---

## Task 6: Modal 基础组件

**Files:**
- Create: `src/components/common/Modal/Modal.tsx`

- [ ] **Step 1: 创建 Modal 基础组件**

创建 `src/components/common/Modal/Modal.tsx`:

```typescript
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  closeOnClickOutside?: boolean;
  children: React.ReactNode;
}

export default function Modal({ isOpen, onClose, closeOnClickOutside = true, children }: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      // 保存当前焦点元素
      previousFocusRef.current = document.activeElement as HTMLElement;

      // 阻止背景滚动
      document.body.style.overflow = 'hidden';

      return () => {
        // 恢复滚动
        document.body.style.overflow = '';
        
        // 恢复焦点
        if (previousFocusRef.current) {
          previousFocusRef.current.focus();
        }
      };
    }
  }, [isOpen]);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (closeOnClickOutside && e.target === overlayRef.current) {
      onClose();
    }
  };

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={handleOverlayClick}
      style={{
        animation: 'fadeIn 200ms ease-out',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-[480px] max-h-[80vh] mx-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-2xl overflow-hidden"
        style={{
          animation: 'scaleIn 200ms ease-out',
        }}
      >
        {children}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleIn {
          from {
            opacity: 0;
            transform: scale(0.95);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
      `}</style>
    </div>,
    document.body
  );
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Modal/Modal.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Modal/Modal.tsx
git commit -m "feat(modal): add Modal base component

- Render in Portal to body
- Add backdrop with blur effect
- Support ESC key to close
- Handle focus management
- Prevent background scroll
- Add fade and scale animations"
```

---

## Task 7: 确认对话框组件

**Files:**
- Create: `src/components/common/Modal/ConfirmModal.tsx`

- [ ] **Step 1: 创建 ConfirmModal 组件**

创建 `src/components/common/Modal/ConfirmModal.tsx`:

```typescript
import React, { useRef, useEffect } from 'react';
import { HelpCircle, AlertTriangle, AlertCircle } from 'lucide-react';
import Modal from './Modal';
import type { ModalConfig, ModalType } from './ModalContext';

interface ConfirmModalProps {
  isOpen: boolean;
  config: ModalConfig;
  onConfirm: () => void;
  onCancel: () => void;
}

const MODAL_ICONS: Record<ModalType, React.ComponentType<{ className?: string }>> = {
  info: HelpCircle,
  warning: AlertTriangle,
  danger: AlertCircle,
};

const MODAL_COLORS: Record<ModalType, { icon: string; button: string }> = {
  info: {
    icon: 'text-blue-500',
    button: 'bg-indigo-600 hover:bg-indigo-700 focus:ring-indigo-500',
  },
  warning: {
    icon: 'text-amber-500',
    button: 'bg-amber-600 hover:bg-amber-700 focus:ring-amber-500',
  },
  danger: {
    icon: 'text-red-500',
    button: 'bg-red-600 hover:bg-red-700 focus:ring-red-500',
  },
};

export default function ConfirmModal({ isOpen, config, onConfirm, onCancel }: ConfirmModalProps) {
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  const type = config.type ?? 'info';
  const Icon = MODAL_ICONS[type];
  const colors = MODAL_COLORS[type];

  useEffect(() => {
    if (isOpen && confirmButtonRef.current) {
      // 聚焦到确认按钮
      setTimeout(() => confirmButtonRef.current?.focus(), 100);
    }
  }, [isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onCancel} closeOnClickOutside={config.closeOnClickOutside}>
      <div className="flex flex-col">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start gap-3">
          <Icon className={`w-6 h-6 flex-shrink-0 mt-0.5 ${colors.icon}`} />
          <h2
            id="modal-title"
            className="flex-1 text-lg font-semibold text-zinc-900 dark:text-zinc-100"
          >
            {config.title}
          </h2>
        </div>

        {/* Content */}
        <div id="modal-description" className="px-6 pb-4 text-sm text-zinc-700 dark:text-zinc-300">
          {typeof config.message === 'string' ? (
            <p>{config.message}</p>
          ) : (
            config.message
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-zinc-400 transition-colors"
          >
            {config.cancelText ?? '取消'}
          </button>
          <button
            ref={confirmButtonRef}
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-medium rounded-lg text-white focus:outline-none focus:ring-2 transition-colors ${colors.button}`}
          >
            {config.confirmText ?? '确认'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Modal/ConfirmModal.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Modal/ConfirmModal.tsx
git commit -m "feat(modal): add ConfirmModal component

- Implement confirm dialog with header/body/footer
- Support info/warning/danger types with different colors
- Auto-focus confirm button on open
- Add ARIA attributes for accessibility"
```

---

## Task 8: Modal Hook API

**Files:**
- Create: `src/components/common/Modal/useModal.ts`

- [ ] **Step 1: 创建 useModal Hook**

创建 `src/components/common/Modal/useModal.ts`:

```typescript
import { useCallback } from 'react';
import { useModalContext, ModalConfig } from './ModalContext';

export function useModal() {
  const { confirm: confirmFn } = useModalContext();

  const confirm = useCallback(
    (config: ModalConfig): Promise<boolean> => {
      return confirmFn(config);
    },
    [confirmFn]
  );

  return {
    confirm,
  };
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Modal/useModal.ts
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Modal/useModal.ts
git commit -m "feat(modal): add useModal hook API

- Provide simple confirm API
- Return Promise<boolean> for async handling"
```

---

## Task 9: Modal 容器

**Files:**
- Create: `src/components/common/Modal/ModalContainer.tsx`

- [ ] **Step 1: 创建 ModalContainer**

创建 `src/components/common/Modal/ModalContainer.tsx`:

```typescript
import React from 'react';
import { useModalContext } from './ModalContext';
import ConfirmModal from './ConfirmModal';

export default function ModalContainer() {
  const { modalState, closeModal } = useModalContext();

  if (!modalState.config) return null;

  return (
    <ConfirmModal
      isOpen={modalState.isOpen}
      config={modalState.config}
      onConfirm={() => closeModal(true)}
      onCancel={() => closeModal(false)}
    />
  );
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/Modal/ModalContainer.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/Modal/ModalContainer.tsx
git commit -m "feat(modal): add ModalContainer

- Connect ConfirmModal to ModalContext
- Handle confirm/cancel callbacks
- Resolve promise on user action"
```

---

## Task 10: Dialog Provider

**Files:**
- Create: `src/components/common/DialogProvider.tsx`

- [ ] **Step 1: 创建 DialogProvider**

创建 `src/components/common/DialogProvider.tsx`:

```typescript
import React from 'react';
import { ToastProvider } from './Toast/ToastContext';
import { ModalProvider } from './Modal/ModalContext';
import ToastContainer from './Toast/ToastContainer';
import ModalContainer from './Modal/ModalContainer';

interface DialogProviderProps {
  children: React.ReactNode;
}

export function DialogProvider({ children }: DialogProviderProps) {
  return (
    <ToastProvider>
      <ModalProvider>
        {children}
        <ToastContainer />
        <ModalContainer />
      </ModalProvider>
    </ToastProvider>
  );
}
```

- [ ] **Step 2: 验证文件创建**

运行:
```bash
ls src/components/common/DialogProvider.tsx
```

Expected: 文件存在

- [ ] **Step 3: 提交**

```bash
git add src/components/common/DialogProvider.tsx
git commit -m "feat(dialog): add DialogProvider

- Combine ToastProvider and ModalProvider
- Render ToastContainer and ModalContainer
- Provide unified dialog system setup"
```

---

## Task 11: 集成 DialogProvider 到 App

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: 在 App.tsx 中集成 DialogProvider**

修改 `src/App.tsx`，在现有 Provider 链中添加 DialogProvider：

```typescript
import React, { useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AppProvider } from './context/AppContext';
import { LanguageProvider } from './context/LanguageContext';
import { UserProvider, useUser } from './context/UserContext';
import { ChatProvider, useChat } from './context/ChatContext';
import { KnowledgeProvider } from './context/KnowledgeContext';
import { DialogProvider } from './components/common/DialogProvider';
import { useT } from './context/LanguageContext';
import LoginView from './components/views/LoginView';
import MainLayout from './components/layout/MainLayout';

function AppContent() {
  const { isLoggedIn, isLoading, initFromStorage, accessToken } = useUser();
  const { connect, disconnect } = useChat();
  const t = useT();

  useEffect(() => {
    // 初始化用户状态：从存储加载并尝试自动登录
    // 只在组件挂载时执行一次
    initFromStorage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 监听登录状态，登录后连接 WebSocket，登出后断开
  useEffect(() => {
    if (isLoggedIn && accessToken) {
      console.log('[App] User logged in, connecting to WebSocket...');
      connect(accessToken);
    } else {
      console.log('[App] User logged out, disconnecting from WebSocket...');
      disconnect();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, accessToken]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#09090b] text-zinc-300">
        <div className="text-center">
          <div className="mb-4 animate-pulse text-4xl">⚡</div>
          <div>{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return <LoginView />;
  }

  return <MainLayout />;
}

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <UserProvider>
          <ChatProvider>
            <KnowledgeProvider>
              <AppProvider>
                <DialogProvider>
                  <AppContent />
                </DialogProvider>
              </AppProvider>
            </KnowledgeProvider>
          </ChatProvider>
        </UserProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
```

- [ ] **Step 2: 验证应用启动**

运行:
```bash
cd packages/desktop && pnpm dev
```

Expected: 应用正常启动，无错误

- [ ] **Step 3: 提交**

```bash
git add src/App.tsx
git commit -m "feat(app): integrate DialogProvider

- Add DialogProvider to provider chain
- Enable Toast and Modal globally"
```

---

## Task 12: 添加国际化文本

**Files:**
- Modify: `src/locales/zh-CN.json`
- Modify: `src/locales/en-US.json`

- [ ] **Step 1: 添加中文国际化**

在 `src/locales/zh-CN.json` 中添加 dialog 配置（在文件末尾，common 之后）：

```json
  "dialog": {
    "confirm": "确认",
    "cancel": "取消",
    "close": "关闭",
    "delete": "删除",
    "deleteTitle": "删除确认",
    "ok": "好的"
  }
```

- [ ] **Step 2: 添加英文国际化**

在 `src/locales/en-US.json` 中添加 dialog 配置（在文件末尾，common 之后）：

```json
  "dialog": {
    "confirm": "Confirm",
    "cancel": "Cancel",
    "close": "Close",
    "delete": "Delete",
    "deleteTitle": "Delete Confirmation",
    "ok": "OK"
  }
```

- [ ] **Step 3: 验证 JSON 格式**

运行:
```bash
cd packages/desktop && pnpm dev
```

Expected: 无 JSON 解析错误

- [ ] **Step 4: 提交**

```bash
git add src/locales/zh-CN.json src/locales/en-US.json
git commit -m "feat(i18n): add dialog internationalization

- Add Chinese dialog texts
- Add English dialog texts"
```

---

## Task 13: 替换 AgentsView 中的 alert/confirm

**Files:**
- Modify: `src/components/views/AgentsView.tsx`

- [ ] **Step 1: 导入 Toast 和 Modal hooks**

在 `src/components/views/AgentsView.tsx` 顶部添加导入：

```typescript
import { useToast } from '@/components/common/Toast/useToast';
import { useModal } from '@/components/common/Modal/useModal';
```

- [ ] **Step 2: 在组件中初始化 hooks**

在 `AgentsView` 组件函数开头（`const t = useT();` 之后）添加：

```typescript
const toast = useToast();
const modal = useModal();
```

- [ ] **Step 3: 替换 saveAgent 中的 alert (第249行)**

替换：
```typescript
alert(t('common.saveSuccess'));
```

为：
```typescript
toast.success(t('common.saveSuccess'));
```

- [ ] **Step 4: 替换 saveAgent 中的 alert (第253行)**

替换：
```typescript
alert(t('common.saveFailed'));
```

为：
```typescript
toast.error(t('common.saveFailed'));
```

- [ ] **Step 5: 替换 saveAgent 中的 alert (第257行)**

替换：
```typescript
alert(t('common.error'));
```

为：
```typescript
toast.error(t('common.error'));
```

- [ ] **Step 6: 替换 deleteAgent 中的 confirm (第265行)**

替换：
```typescript
if (!window.confirm(t('agents.deleteConfirm', { name: agent.name }))) {
  return;
}
```

为：
```typescript
const confirmed = await modal.confirm({
  title: t('dialog.deleteTitle'),
  message: t('agents.deleteConfirm', { name: agent.name }),
  confirmText: t('dialog.delete'),
  cancelText: t('dialog.cancel'),
  type: 'danger',
});

if (!confirmed) {
  return;
}
```

- [ ] **Step 7: 替换 deleteAgent 中的 alert (第272行)**

替换：
```typescript
alert(t('common.deleteSuccess'));
```

为：
```typescript
toast.success(t('common.deleteSuccess'));
```

- [ ] **Step 8: 替换 deleteAgent 中的 alert (第280行)**

替换：
```typescript
alert(t('common.error'));
```

为：
```typescript
toast.error(t('common.error'));
```

- [ ] **Step 9: 替换 toggleAgentEnabled 中的 alert (第292行)**

替换：
```typescript
alert(t('common.error'));
```

为：
```typescript
toast.error(t('common.error'));
```

- [ ] **Step 10: 验证编译**

运行:
```bash
cd packages/desktop && pnpm dev
```

Expected: 无 TypeScript 错误，应用正常运行

- [ ] **Step 11: 手动测试**

1. 测试保存成功 Toast
2. 测试删除确认 Modal
3. 测试错误 Toast

Expected: 所有弹窗正常显示

- [ ] **Step 12: 提交**

```bash
git add src/components/views/AgentsView.tsx
git commit -m "refactor(agents): replace alert/confirm with Toast/Modal

- Replace 6 alert() calls with toast.success/error()
- Replace 1 confirm() call with modal.confirm()
- Use i18n for dialog texts"
```

---

## Task 14: 替换 ModelsView 中的 alert/confirm

**Files:**
- Modify: `src/components/views/ModelsView.tsx`

- [ ] **Step 1: 导入 Toast 和 Modal hooks**

在 `src/components/views/ModelsView.tsx` 顶部添加导入：

```typescript
import { useToast } from '@/components/common/Toast/useToast';
import { useModal } from '@/components/common/Modal/useModal';
```

- [ ] **Step 2: 在组件中初始化 hooks**

在 `ModelsView` 组件函数开头（`const t = useT();` 之后）添加：

```typescript
const toast = useToast();
const modal = useModal();
```

- [ ] **Step 3: 替换所有 alert() 调用**

替换第110行：
```typescript
alert(t('models.keyRequired'));
```
为：
```typescript
toast.warning(t('models.keyRequired'));
```

替换第133行：
```typescript
alert(t('models.keyAdded'));
```
为：
```typescript
toast.success(t('models.keyAdded'));
```

替换第153行：
```typescript
alert(t('models.addKeyFirst'));
```
为：
```typescript
toast.warning(t('models.addKeyFirst'));
```

替换第162行：
```typescript
alert(t('common.error'));
```
为：
```typescript
toast.error(t('common.error'));
```

替换第172行：
```typescript
alert(t('common.error'));
```
为：
```typescript
toast.error(t('common.error'));
```

替换第176行：
```typescript
alert(t('common.saveSuccess'));
```
为：
```typescript
toast.success(t('common.saveSuccess'));
```

替换第181行：
```typescript
alert(t('common.error'));
```
为：
```typescript
toast.error(t('common.error'));
```

替换第193行：
```typescript
alert(t('models.idRequired'));
```
为：
```typescript
toast.warning(t('models.idRequired'));
```

替换第201行：
```typescript
alert(t('models.createSuccess'));
```
为：
```typescript
toast.success(t('models.createSuccess'));
```

替换第218行：
```typescript
alert(t('common.error'));
```
为：
```typescript
toast.error(t('common.error'));
```

替换第226行：
```typescript
alert(t('models.cannotDeleteBuiltin'));
```
为：
```typescript
toast.warning(t('models.cannotDeleteBuiltin'));
```

- [ ] **Step 4: 替换 confirm() 调用 (第230行)**

替换：
```typescript
if (!window.confirm(t('models.deleteConfirm'))) {
  return;
}
```

为：
```typescript
const confirmed = await modal.confirm({
  title: t('dialog.deleteTitle'),
  message: t('models.deleteConfirm'),
  confirmText: t('dialog.delete'),
  cancelText: t('dialog.cancel'),
  type: 'danger',
});

if (!confirmed) {
  return;
}
```

替换第241行（deleteModel 中的最后一个 alert）：
```typescript
alert(t('common.error'));
```
为：
```typescript
toast.error(t('common.error'));
```

- [ ] **Step 5: 验证编译**

运行:
```bash
cd packages/desktop && pnpm dev
```

Expected: 无 TypeScript 错误

- [ ] **Step 6: 手动测试**

测试 Models 页面的所有提示场景

Expected: 所有弹窗正常显示

- [ ] **Step 7: 提交**

```bash
git add src/components/views/ModelsView.tsx
git commit -m "refactor(models): replace alert/confirm with Toast/Modal

- Replace 11 alert() calls with toast methods
- Replace 1 confirm() call with modal.confirm()
- Use appropriate toast types (success/error/warning)"
```

---

## Task 15: 替换 TeamsView 中的 alert/confirm

**Files:**
- Modify: `src/components/views/TeamsView.tsx`

- [ ] **Step 1: 导入 Toast 和 Modal hooks**

在 `src/components/views/TeamsView.tsx` 顶部添加导入：

```typescript
import { useToast } from '@/components/common/Toast/useToast';
import { useModal } from '@/components/common/Modal/useModal';
```

- [ ] **Step 2: 在组件中初始化 hooks**

在 `TeamsView` 组件函数开头（`const t = useT();` 之后）添加：

```typescript
const toast = useToast();
const modal = useModal();
```

- [ ] **Step 3: 替换所有 alert() 调用**

替换第104行：
```typescript
alert(t('agentGroups.nameRequired'));
```
为：
```typescript
toast.warning(t('agentGroups.nameRequired'));
```

替换第108行：
```typescript
alert(t('agentGroups.entryAgentRequired'));
```
为：
```typescript
toast.warning(t('agentGroups.entryAgentRequired'));
```

替换第122行：
```typescript
alert(t('common.saveFailed'));
```
为：
```typescript
toast.error(t('common.saveFailed'));
```

替换第140行：
```typescript
alert(t('common.saveSuccess'));
```
为：
```typescript
toast.success(t('common.saveSuccess'));
```

替换第149行：
```typescript
alert(t('common.success'));
```
为：
```typescript
toast.success(t('common.success'));
```

替换第157行：
```typescript
alert(error?.response?.data?.error || t('common.error'));
```
为：
```typescript
toast.error(error?.response?.data?.error || t('common.error'));
```

- [ ] **Step 4: 替换 confirm() 调用 (第164行)**

替换：
```typescript
if (!window.confirm(t('agentGroups.deleteConfirm', { name }))) {
  return;
}
```

为：
```typescript
const confirmed = await modal.confirm({
  title: t('dialog.deleteTitle'),
  message: t('agentGroups.deleteConfirm', { name }),
  confirmText: t('dialog.delete'),
  cancelText: t('dialog.cancel'),
  type: 'danger',
});

if (!confirmed) {
  return;
}
```

替换第175行（deleteTeam 中的 alert）：
```typescript
alert(t('common.error'));
```
为：
```typescript
toast.error(t('common.error'));
```

- [ ] **Step 5: 验证编译**

运行:
```bash
cd packages/desktop && pnpm dev
```

Expected: 无 TypeScript 错误

- [ ] **Step 6: 手动测试**

测试 Teams 页面的所有提示场景

Expected: 所有弹窗正常显示

- [ ] **Step 7: 提交**

```bash
git add src/components/views/TeamsView.tsx
git commit -m "refactor(teams): replace alert/confirm with Toast/Modal

- Replace 6 alert() calls with toast methods
- Replace 1 confirm() call with modal.confirm()
- Use appropriate toast types (success/error/warning)"
```

---

## Task 16: 替换 SettingsView 中的 alert

**Files:**
- Modify: `src/components/views/SettingsView.tsx`

- [ ] **Step 1: 导入 Toast hook**

在 `src/components/views/SettingsView.tsx` 顶部添加导入：

```typescript
import { useToast } from '@/components/common/Toast/useToast';
```

- [ ] **Step 2: 在组件中初始化 hook**

在 `SettingsView` 组件函数开头（`const t = useT();` 之后）添加：

```typescript
const toast = useToast();
```

- [ ] **Step 3: 替换所有 alert() 调用**

替换第147行：
```typescript
alert(t('common.save_success'));
```
为：
```typescript
toast.success(t('common.save_success'));
```

替换第152行：
```typescript
alert(t('common.error'));
```
为：
```typescript
toast.error(t('common.error'));
```

- [ ] **Step 4: 验证编译**

运行:
```bash
cd packages/desktop && pnpm dev
```

Expected: 无 TypeScript 错误

- [ ] **Step 5: 手动测试**

测试 Settings 页面的保存功能

Expected: Toast 正常显示

- [ ] **Step 6: 提交**

```bash
git add src/components/views/SettingsView.tsx
git commit -m "refactor(settings): replace alert with Toast

- Replace 2 alert() calls with toast methods"
```

---

## Task 17: 检查 LoginView 并替换 alert/confirm（如有）

**Files:**
- Modify: `src/components/views/LoginView.tsx` (如果有 alert/confirm)

- [ ] **Step 1: 搜索 LoginView 中的 alert/confirm**

运行:
```bash
grep -n "alert\|confirm" src/components/views/LoginView.tsx
```

Expected: 显示所有 alert/confirm 使用位置（如果有）

- [ ] **Step 2: 如果存在 alert/confirm，进行替换**

如果 Step 1 发现了 alert/confirm 使用：

1. 添加导入：
```typescript
import { useToast } from '@/components/common/Toast/useToast';
import { useModal } from '@/components/common/Modal/useModal';
```

2. 初始化 hooks：
```typescript
const toast = useToast();
const modal = useModal();
```

3. 替换所有 alert() 为 toast.success/error/warning/info()
4. 替换所有 confirm() 为 modal.confirm()

如果 Step 1 没有发现任何 alert/confirm，跳过此任务。

- [ ] **Step 3: 验证编译**

运行:
```bash
cd packages/desktop && pnpm dev
```

Expected: 无 TypeScript 错误

- [ ] **Step 4: 提交（如果有修改）**

```bash
git add src/components/views/LoginView.tsx
git commit -m "refactor(login): replace alert/confirm with Toast/Modal"
```

---

## Task 18: 全面回归测试

**Files:**
- Test: All Views with dialog usage

- [ ] **Step 1: 测试 Toast 功能**

依次测试：
1. AgentsView: 保存成功、保存失败、删除成功等
2. ModelsView: 添加密钥、创建模型、删除模型等
3. TeamsView: 创建团队、保存团队、删除团队等
4. SettingsView: 保存设置

验证：
- Toast 显示在右上角
- 多个 Toast 正确堆叠
- Toast 自动消失
- 手动关闭 Toast 功能正常
- 图标和颜色正确

- [ ] **Step 2: 测试 Modal 功能**

依次测试：
1. AgentsView: 删除 Agent 确认
2. ModelsView: 删除 Model 确认
3. TeamsView: 删除 Team 确认

验证：
- Modal 显示在屏幕中央
- 遮罩层正确显示
- ESC 键关闭 Modal
- 点击遮罩关闭 Modal
- 确认/取消按钮功能正常
- 焦点管理正确

- [ ] **Step 3: 测试亮色/暗色主题**

1. 切换到亮色主题
2. 触发 Toast 和 Modal
3. 切换到暗色主题
4. 再次触发 Toast 和 Modal

验证：
- 两种主题下样式都正确
- 主题切换时已显示的弹窗正确更新

- [ ] **Step 4: 测试国际化**

1. 切换到中文
2. 触发包含 dialog.* 键的 Modal
3. 切换到英文
4. 再次触发 Modal

验证：
- 按钮文本正确翻译

- [ ] **Step 5: 记录测试结果**

创建测试报告文件:

```bash
cat > packages/desktop/docs/superpowers/plans/2026-04-22-unified-dialog-system-test-report.md << 'EOF'
# 统一弹窗系统测试报告

## 测试日期
[填写测试日期]

## Toast 测试
- [ ] 右上角位置正确
- [ ] 多个 Toast 堆叠正常
- [ ] 自动消失计时正确
- [ ] 手动关闭功能正常
- [ ] Success 类型 (绿色)
- [ ] Error 类型 (红色)
- [ ] Warning 类型 (黄色)
- [ ] Info 类型 (蓝色)

## Modal 测试
- [ ] 屏幕中央位置正确
- [ ] 遮罩层显示正确
- [ ] ESC 键关闭功能
- [ ] 点击遮罩关闭功能
- [ ] 确认按钮功能
- [ ] 取消按钮功能
- [ ] 焦点管理正确
- [ ] Info 类型 (蓝色)
- [ ] Warning 类型 (黄色)
- [ ] Danger 类型 (红色)

## 主题测试
- [ ] 亮色主题下 Toast 样式
- [ ] 亮色主题下 Modal 样式
- [ ] 暗色主题下 Toast 样式
- [ ] 暗色主题下 Modal 样式
- [ ] 主题切换时实时更新

## 国际化测试
- [ ] 中文按钮文本
- [ ] 英文按钮文本
- [ ] 语言切换功能

## 业务场景测试
- [ ] AgentsView 所有提示
- [ ] ModelsView 所有提示
- [ ] TeamsView 所有提示
- [ ] SettingsView 所有提示

## 问题记录
[记录发现的问题]

## 测试结论
[通过/需要修复]
EOF
```

- [ ] **Step 6: 完成测试后提交报告**

```bash
git add packages/desktop/docs/superpowers/plans/2026-04-22-unified-dialog-system-test-report.md
git commit -m "test(dialog): add comprehensive test report"
```

---

## Task 19: 文档更新

**Files:**
- Create: `packages/desktop/docs/dialog-system-usage.md`

- [ ] **Step 1: 创建使用文档**

创建 `packages/desktop/docs/dialog-system-usage.md`:

```markdown
# 统一弹窗系统使用指南

## 概述

项目提供了统一的弹窗系统，包括 Toast 通知和 Modal 对话框，用于替代原生的 \`alert()\` 和 \`confirm()\`。

## Toast 通知

### 基本用法

\`\`\`typescript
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
\`\`\`

### 高级用法

\`\`\`typescript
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
\`\`\`

## Modal 对话框

### 基本用法

\`\`\`typescript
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
\`\`\`

### Modal 类型

- \`info\`: 普通信息（蓝色确认按钮）
- \`warning\`: 警告信息（黄色确认按钮）
- \`danger\`: 危险操作（红色确认按钮）

### 自定义配置

\`\`\`typescript
const confirmed = await modal.confirm({
  title: '重要操作',
  message: '这是一个重要操作的描述',
  confirmText: '继续',
  cancelText: '返回',
  type: 'warning',
  closeOnClickOutside: false, // 禁止点击遮罩关闭
});
\`\`\`

## 国际化支持

使用 \`useT()\` hook 配合国际化键：

\`\`\`typescript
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
\`\`\`

## 最佳实践

1. **选择合适的类型**
   - 成功操作 → \`toast.success()\`
   - 错误提示 → \`toast.error()\`
   - 警告信息 → \`toast.warning()\`
   - 普通信息 → \`toast.info()\`

2. **确认对话框的类型**
   - 删除操作 → \`type: 'danger'\`
   - 警告操作 → \`type: 'warning'\`
   - 普通确认 → \`type: 'info'\`

3. **异步处理**
   - Modal 的 \`confirm()\` 返回 Promise，使用 \`await\` 等待用户响应
   - 在 async 函数中使用，或使用 \`.then()\`

4. **错误消息**
   - 对于 API 错误，优先显示服务器返回的错误信息
   - 使用 \`error?.response?.data?.error || t('common.error')\`

5. **持续时间**
   - 成功消息：3秒（默认）
   - 错误消息：5秒（默认）
   - 重要信息可以自定义更长时间

## 主题支持

Toast 和 Modal 自动跟随应用的亮色/暗色主题，无需额外配置。
\`\`\`

- [ ] **Step 2: 验证文档创建**

运行:
```bash
ls packages/desktop/docs/dialog-system-usage.md
```

Expected: 文件存在

- [ ] **Step 3: 提交文档**

```bash
git add packages/desktop/docs/dialog-system-usage.md
git commit -m "docs: add dialog system usage guide

- Document Toast and Modal usage
- Add examples for common scenarios
- Include i18n and best practices"
```

---

## Task 20: 最终验证和清理

**Files:**
- Verify: All modified files

- [ ] **Step 1: 验证没有遗留的 alert/confirm**

运行:
```bash
grep -rn "alert(" src/components/views/ --include="*.tsx" --include="*.ts"
grep -rn "window.confirm" src/components/views/ --include="*.tsx" --include="*.ts"
```

Expected: 应该没有输出（所有已被替换）

- [ ] **Step 2: 运行完整构建**

运行:
```bash
cd packages/desktop && pnpm build
```

Expected: 构建成功，无错误

- [ ] **Step 3: 检查 TypeScript 类型**

运行:
```bash
cd packages/desktop && pnpm tsc --noEmit
```

Expected: 无类型错误

- [ ] **Step 4: 创建最终总结文档**

```bash
cat > packages/desktop/docs/superpowers/plans/2026-04-22-unified-dialog-system-summary.md << 'EOF'
# 统一弹窗系统实施总结

## 完成日期
[填写完成日期]

## 实施内容

### 新增组件
- Toast 系统 (4 个文件)
- Modal 系统 (5 个文件)
- DialogProvider (1 个文件)

### 修改文件
- App.tsx: 集成 DialogProvider
- 国际化文件: 添加 dialog 相关文本
- AgentsView.tsx: 替换 7 处
- ModelsView.tsx: 替换 11 处
- TeamsView.tsx: 替换 6 处
- SettingsView.tsx: 替换 2 处

### 替换统计
- 总计替换 alert(): 26 处
- 总计替换 confirm(): 4 处

## 功能特性
- ✅ Toast 通知系统（右上角非阻塞式）
- ✅ Modal 对话框系统（中央模态式）
- ✅ 支持亮色/暗色主题
- ✅ 国际化支持
- ✅ TypeScript 类型安全
- ✅ 可访问性支持（ARIA、键盘操作）
- ✅ 流畅动画效果

## 测试结果
[参考测试报告]

## 后续优化建议
1. 添加单元测试
2. 性能监控和优化
3. 移动端响应式适配
4. 添加更多自定义选项

## 相关文档
- 设计文档: docs/superpowers/specs/2026-04-22-unified-dialog-system-design.md
- 使用指南: docs/dialog-system-usage.md
- 测试报告: docs/superpowers/plans/2026-04-22-unified-dialog-system-test-report.md
EOF
```

- [ ] **Step 5: 提交总结文档**

```bash
git add packages/desktop/docs/superpowers/plans/2026-04-22-unified-dialog-system-summary.md
git commit -m "docs: add dialog system implementation summary"
```

- [ ] **Step 6: 创建最终合并提交（可选）**

如果需要，可以创建一个总结性的标签：

```bash
git tag -a dialog-system-v1.0 -m "完成统一弹窗系统实施

- 实现 Toast 和 Modal 系统
- 替换所有原生 alert/confirm
- 支持主题和国际化
"
```

---

## 自我审查清单

### 规范覆盖检查
- ✅ Toast 通知系统完整实现
- ✅ Modal 对话框系统完整实现
- ✅ DialogProvider 统一管理
- ✅ App.tsx 集成
- ✅ 国际化支持
- ✅ 业务代码迁移（AgentsView, ModelsView, TeamsView, SettingsView）
- ✅ 主题支持（Tailwind dark mode）
- ✅ 可访问性（ARIA、键盘、焦点管理）
- ✅ 动画效果
- ✅ 文档编写

### 占位符检查
- ✅ 无 TBD 或 TODO
- ✅ 所有代码块完整
- ✅ 所有文件路径具体
- ✅ 所有命令包含预期输出

### 类型一致性检查
- ✅ Toast 接口在所有文件中一致
- ✅ Modal 接口在所有文件中一致
- ✅ Context 命名一致
- ✅ Hook 命名一致（useToast, useModal）
- ✅ 类型导出和导入路径正确

---

**计划完成！总计 20 个任务，每个任务包含详细的步骤和代码。**
