import { X } from 'lucide-react';

/** Erro de ação exibido por cima de qualquer janela (Modal usa z-50). */
export function FloatingError({ message, onClose }: { message: string | null; onClose: () => void }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="fixed inset-x-4 top-4 z-[60] mx-auto flex max-w-lg items-start gap-3 rounded-xl border border-[#F87171]/60 bg-[#241316] px-4 py-3 text-sm text-[#F4F4F5] shadow-2xl"
      onClick={(event) => event.stopPropagation()}
    >
      <p className="min-w-0 flex-1 leading-relaxed">{message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar aviso"
        className="inline-flex h-11 w-11 sm:h-9 sm:w-9 -mr-1.5 -mt-1.5 items-center justify-center rounded-[10px] text-[#F4F4F5] hover:bg-[#F87171]/20 shrink-0 cursor-pointer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
