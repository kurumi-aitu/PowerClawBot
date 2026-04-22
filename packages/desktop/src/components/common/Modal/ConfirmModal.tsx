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
