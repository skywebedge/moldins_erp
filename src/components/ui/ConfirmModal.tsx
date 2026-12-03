'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, LogOut, Trash2, X, Loader2 } from 'lucide-react';
import { Button } from './Button';
import { useLanguage } from '../../context/LanguageContext';

export interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title?: string;
  titleHi?: string;
  message?: string;
  messageHi?: string;
  confirmText?: string;
  confirmTextHi?: string;
  cancelText?: string;
  cancelTextHi?: string;
  variant?: 'danger' | 'warning' | 'primary';
  iconType?: 'delete' | 'logout' | 'alert';
  isLoading?: boolean;
}

export function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  titleHi,
  message,
  messageHi,
  confirmText,
  confirmTextHi,
  cancelText,
  cancelTextHi,
  variant = 'danger',
  iconType = 'alert',
  isLoading = false,
}: ConfirmModalProps) {
  const { lang } = useLanguage();

  if (!isOpen) return null;

  const displayTitle = lang === 'hi' ? titleHi || title : title || titleHi;
  const displayMessage = lang === 'hi' ? messageHi || message : message || messageHi;
  const displayConfirm =
    lang === 'hi' ? confirmTextHi || confirmText || 'हाँ, पुष्टि करें' : confirmText || 'Confirm';
  const displayCancel =
    lang === 'hi' ? cancelTextHi || cancelText || 'रद्द करें' : cancelText || 'Cancel';

  const iconMap = {
    delete: <Trash2 className="w-5 h-5 text-rose-500" />,
    logout: <LogOut className="w-5 h-5 text-indigo-500" />,
    alert: <AlertTriangle className="w-5 h-5 text-amber-500" />,
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[99999] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn"
    >
      <div
        className="relative w-full max-w-md p-5 sm:p-6 bg-surface rounded-t-2xl sm:rounded-2xl border-t sm:border border-border shadow-2xl transition-all transform scale-100 animate-drawer-up sm:animate-scaleUp pb-safe sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-border mx-auto mb-3 shrink-0" />

        <button
          type="button"
          onClick={onClose}
          disabled={isLoading}
          aria-label="Close dialog"
          className="absolute top-4 right-4 p-1.5 text-text-muted hover:text-text-primary rounded-lg transition-colors hover:bg-page"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start gap-3.5 sm:gap-4">
          <div
            className={`p-2.5 sm:p-3 rounded-2xl shrink-0 ${
              variant === 'danger'
                ? 'bg-rose-500/10 border border-rose-500/20'
                : variant === 'warning'
                ? 'bg-amber-500/10 border border-amber-500/20'
                : 'bg-indigo-500/10 border border-indigo-500/20'
            }`}
          >
            {iconMap[iconType]}
          </div>

          <div className="flex-1 min-w-0 pr-2">
            <h3 className="text-base font-bold text-text-primary leading-tight">
              {displayTitle}
            </h3>
            <p className="mt-2 text-xs font-normal text-text-secondary leading-relaxed">
              {displayMessage}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 sm:gap-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
            className="w-full sm:w-auto"
          >
            {displayCancel}
          </Button>

          <Button
            type="button"
            variant={variant === 'danger' ? 'danger' : 'primary'}
            size="sm"
            onClick={onConfirm}
            isLoading={isLoading}
            disabled={isLoading}
            className="w-full sm:w-auto"
          >
            {displayConfirm}
          </Button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

export default ConfirmModal;
