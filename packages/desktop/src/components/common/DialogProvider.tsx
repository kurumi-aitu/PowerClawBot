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
