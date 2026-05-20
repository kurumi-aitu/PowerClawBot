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
