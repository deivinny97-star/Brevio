import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Input, Modal, SegmentedTabs, type TabItem } from '@/src/components/ui';
import {
  formatQuantityBr,
  generateIdempotencyKey,
  parseDecimalQuantity,
  validateInventoryMovementForm,
} from '@/src/lib/catalogValidation';
import type {
  ProductRecord,
  RecordInventoryMovementInput,
  StockMovementType,
} from '@/src/types/domain';

const TYPE_TABS: TabItem<StockMovementType>[] = [
  { value: 'in', label: 'Entrada' },
  { value: 'out', label: 'Saída' },
  { value: 'adjustment', label: 'Ajuste' },
];

export function InventoryMovementModal({
  open,
  product,
  initialType = 'in',
  onClose,
  onSubmit,
}: {
  open: boolean;
  product: ProductRecord | null;
  initialType?: StockMovementType;
  onClose: () => void;
  onSubmit: (
    input: RecordInventoryMovementInput
  ) => Promise<{ ok: boolean; error?: string; wasDuplicate?: boolean }>;
}) {
  const [movementType, setMovementType] = useState<StockMovementType>(initialType);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'quantity' | 'reason', string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef('');

  useEffect(() => {
    if (!open) return;
    setMovementType(initialType);
    setQuantity('');
    setReason('');
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
    submittingRef.current = false;
    idempotencyKeyRef.current = generateIdempotencyKey('mov');
  }, [open, initialType, product?.id]);

  // Prévia meramente informativa; o cálculo real e o lock acontecem no PostgreSQL.
  const previewBalance = useMemo(() => {
    if (!product) return null;
    const parsed = parseDecimalQuantity(quantity);
    if (parsed === null || Number.isNaN(parsed)) return null;
    if (movementType === 'in') return product.stockQuantity + parsed;
    if (movementType === 'out') return product.stockQuantity - parsed;
    return parsed;
  }, [product, movementType, quantity]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!product || submittingRef.current) return;

    setFormError(null);
    const input: RecordInventoryMovementInput = {
      productId: product.id,
      movementType,
      quantity,
      reason,
      idempotencyKey: idempotencyKeyRef.current,
    };

    const validation = validateInventoryMovementForm(input);
    if (!validation.valid) {
      setFieldErrors({
        quantity: validation.fieldErrors.quantity,
        reason: validation.fieldErrors.reason,
      });
      setFormError(validation.error ?? 'Verifique os campos destacados.');
      return;
    }

    if (movementType === 'out' && validation.normalized.quantity > product.stockQuantity) {
      setFieldErrors({
        quantity: `Quantidade maior que o saldo disponível (${formatQuantityBr(product.stockQuantity)}).`,
      });
      setFormError('Estoque insuficiente para esta saída.');
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setSubmitting(true);

    const result = await onSubmit(input);

    submittingRef.current = false;
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? 'Não foi possível registrar a movimentação.');
    }
  };

  const quantityLabel =
    movementType === 'adjustment'
      ? 'Novo saldo contado'
      : movementType === 'in'
        ? 'Quantidade de entrada'
        : 'Quantidade de saída';

  const reasonPlaceholder =
    movementType === 'in'
      ? 'Ex.: Reposição de fornecedor / Nota fiscal'
      : movementType === 'out'
        ? 'Ex.: Uso interno / Perda / Avaria'
        : 'Ex.: Contagem física mensal';

  return (
    <Modal
      open={open && Boolean(product)}
      onClose={handleClose}
      maxWidthClassName="max-w-lg"
      title="Movimentar estoque"
      description={
        product
          ? `${product.name} · Saldo exibido: ${formatQuantityBr(product.stockQuantity)}`
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-[#F4F4F5]">Tipo de movimentação</span>
          <SegmentedTabs
            items={TYPE_TABS}
            value={movementType}
            onChange={(next) => {
              setMovementType(next);
              setFieldErrors({});
              setFormError(null);
            }}
          />
        </div>

        <Input
          label={quantityLabel}
          inputMode="decimal"
          placeholder={movementType === 'adjustment' ? 'Ex.: 12' : 'Ex.: 5'}
          value={quantity}
          onChange={(e) => {
            setQuantity(e.target.value);
            setFieldErrors((prev) => ({ ...prev, quantity: undefined }));
          }}
          error={fieldErrors.quantity}
          disabled={submitting}
          required
        />

        {product && previewBalance !== null && (
          <div
            className="flex items-center justify-between rounded-md border border-[#262A33] bg-[#14161B] px-4 py-3 text-xs"
            aria-live="polite"
          >
            <span className="text-[#9BA2B0]">Saldo previsto após confirmar (calculado no servidor)</span>
            <span
              className={
                previewBalance < 0
                  ? 'font-mono font-semibold text-[#F87171] tabular-nums'
                  : 'font-mono font-semibold text-[#F4F4F5] tabular-nums'
              }
            >
              {formatQuantityBr(previewBalance)}
            </span>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="movement-reason" className="text-sm font-medium text-[#F4F4F5]">
              Motivo <span className="text-[#F87171]">*</span>
            </label>
            <span className="text-[11px] tabular-nums text-[#9BA2B0]">{reason.length}/300</span>
          </div>
          <textarea
            id="movement-reason"
            rows={2}
            maxLength={300}
            placeholder={reasonPlaceholder}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setFieldErrors((prev) => ({ ...prev, reason: undefined }));
            }}
            disabled={submitting}
            className="w-full rounded-[10px] bg-[#0B0C0F] border border-[#262A33] hover:border-[#363C49] focus:border-[#B5BAC4] px-3.5 py-2.5 text-base md:text-sm text-[#F4F4F5] placeholder:text-[#9BA2B0] transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] disabled:opacity-50 resize-y"
          />
          {fieldErrors.reason && (
            <p className="text-xs text-[#F87171]" role="alert">
              {fieldErrors.reason}
            </p>
          )}
        </div>

        <p className="text-xs text-[#9BA2B0]">
          O histórico é imutável e registra automaticamente data, responsável, saldo anterior e saldo posterior no banco de dados.
        </p>

        <div className="flex items-center justify-end gap-3 border-t border-[#262A33] pt-4">
          <Button variant="secondary" disabled={submitting} onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={submitting} disabled={submitting}>
            Confirmar movimentação
          </Button>
        </div>
      </form>
    </Modal>
  );
}
