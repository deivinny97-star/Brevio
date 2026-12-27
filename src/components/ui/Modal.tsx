import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/src/lib/cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClassName?: string;
  scrollable?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClassName = 'max-w-lg',
  scrollable = false,
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80',
        scrollable && 'overflow-y-auto'
      )}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={cn(
          'w-full rounded-xl bg-[#191C22] border border-[#262A33] shadow-2xl',
          scrollable && 'flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden',
          maxWidthClassName
        )}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className={cn(
            'flex items-start justify-between gap-4 border-b border-[#262A33] px-5 py-4 sm:px-6 sm:py-5',
            scrollable && 'shrink-0'
          )}
        >
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-[#F4F4F5] tracking-tight">{title}</h2>
            {description && <p className="mt-1 text-sm text-[#B5BAC4]">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-[10px] text-[#B5BAC4] hover:text-[#F4F4F5] hover:bg-[#262A33]/60 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className={cn(
            'px-5 py-4 sm:px-6 sm:py-5',
            scrollable && 'min-h-0 flex-1 overflow-y-auto overscroll-contain'
          )}
        >
          {children}
        </div>

        {footer && (
          <div
            className={cn(
              'flex items-center justify-end gap-3 border-t border-[#262A33] px-5 py-4 sm:px-6',
              scrollable && 'shrink-0 flex-wrap'
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
