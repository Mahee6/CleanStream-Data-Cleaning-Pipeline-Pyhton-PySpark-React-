import React, { useEffect } from 'react';
import { AlertTriangle, AlertCircle, Info, Trash2, X, Loader2 } from 'lucide-react';
import clsx from 'clsx';

// Reusable enterprise confirmation modal for destructive and confirmation actions
export default function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed? This action cannot be undone.',
  itemName,
  confirmText = 'Delete',
  cancelText = 'Cancel',
  variant = 'danger',
  isLoading = false,
}) {
  // Handle ESC key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isLoading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const iconConfig = {
    danger: {
      Icon: Trash2,
      iconBg: 'bg-red-50 border-red-100 text-red-600',
      btnClass: 'bg-red-600 hover:bg-red-700 text-white shadow-xs focus:ring-red-500',
    },
    warning: {
      Icon: AlertTriangle,
      iconBg: 'bg-amber-50 border-amber-100 text-amber-600',
      btnClass: 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs focus:ring-amber-500',
    },
    info: {
      Icon: Info,
      iconBg: 'bg-blue-50 border-blue-100 text-blue-600',
      btnClass: 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs focus:ring-blue-500',
    },
  }[variant] || {
    Icon: AlertCircle,
    iconBg: 'bg-red-50 border-red-100 text-red-600',
    btnClass: 'bg-red-600 hover:bg-red-700 text-white shadow-xs focus:ring-red-500',
  };

  const { Icon, iconBg, btnClass } = iconConfig;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs transition-opacity animate-in fade-in duration-150">
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden flex flex-col transform transition-all animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmation-modal-title"
      >
        {/* Modal Header & Content */}
        <div className="p-6 pb-5 flex items-start gap-4">
          <div className={clsx('p-3 rounded-xl border shrink-0', iconBg)}>
            <Icon size={20} />
          </div>

          <div className="flex-1 min-w-0 pt-0.5">
            <div className="flex items-center justify-between gap-2">
              <h3 id="confirmation-modal-title" className="text-sm font-semibold text-slate-900 leading-snug">
                {title}
              </h3>
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition-colors disabled:opacity-50"
                aria-label="Close dialog"
              >
                <X size={15} />
              </button>
            </div>

            {itemName && (
              <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-slate-100/80 border border-slate-200/80 font-mono text-xs text-slate-800 break-all">
                {itemName}
              </div>
            )}

            <p className="text-xs text-slate-600 mt-2.5 leading-relaxed">
              {message}
            </p>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="px-6 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelText}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={clsx(
              'inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50',
              btnClass
            )}
          >
            {isLoading ? <Loader2 size={13} className="animate-spin" /> : null}
            <span>{confirmText}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
