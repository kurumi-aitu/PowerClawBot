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
