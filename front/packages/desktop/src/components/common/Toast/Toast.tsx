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
