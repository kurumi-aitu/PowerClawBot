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
