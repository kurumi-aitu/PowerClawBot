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
