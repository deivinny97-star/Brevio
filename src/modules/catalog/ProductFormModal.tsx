import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Input, Modal, Select, type SelectOption } from '@/src/components/ui';
import {
  formatCentsToInput,
  generateIdempotencyKey,
  validateProductForm,
} from '@/src/lib/catalogValidation';
import type { CatalogCategoryRecord, ProductFormInput, ProductRecord } from '@/src/types/domain';

export function ProductFormModal({
  open,
  mode,
  initialProduct,
  categories,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  initialProduct?: ProductRecord | null;
  categories: CatalogCategoryRecord[];
  onClose: () => void;
  onSubmit: (
    input: ProductFormInput,
    idempotencyKey?: string
  ) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [trackInventory, setTrackInventory] = useState(true);
  const [minStockQuantity, setMinStockQuantity] = useState('0');
  const [initialStock, setInitialStock] = useState('0');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<
      Record<
        'name' | 'description' | 'categoryId' | 'sku' | 'barcode' | 'price' | 'cost' | 'minStockQuantity' | 'initialStock',
        string
      >
    >
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef('');
  const formId = useId();

  useEffect(() => {
    if (!open) return;
    idempotencyKeyRef.current = generateIdempotencyKey('init');
    if (mode === 'edit' && initialProduct) {
      setName(initialProduct.name);
      setDescription(initialProduct.description ?? '');
      setCategoryId(initialProduct.categoryId ?? '');
      setSku(initialProduct.sku ?? '');
      setBarcode(initialProduct.barcode ?? '');
      setPrice(formatCentsToInput(initialProduct.priceCents));
      setCost(formatCentsToInput(initialProduct.costCents));
      setTrackInventory(initialProduct.trackInventory);
      setMinStockQuantity(String(initialProduct.minStockQuantity).replace('.', ','));
      setInitialStock('0');
    } else {
      setName('');
      setDescription('');
      setCategoryId('');
      setSku('');
      setBarcode('');
      setPrice('');
      setCost('');
      setTrackInventory(true);
      setMinStockQuantity('0');
      setInitialStock('0');
    }
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
    submittingRef.current = false;
  }, [open, mode, initialProduct]);

  const categoryOptions: SelectOption[] = [
    { value: '', label: 'Sem categoria' },
    ...categories.map((cat) => ({ value: cat.id, label: cat.name })),
  ];

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setFormError(null);
    const input: ProductFormInput = {
      name,
      description,
      categoryId,
      sku,
      barcode,
      price,
      cost,
      trackInventory,
      minStockQuantity,
      initialStock,
    };

    const validation = validateProductForm(input, { mode });
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.error ?? 'Verifique os campos destacados.');
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setSubmitting(true);

    const result = await onSubmit(
      input,
      mode === 'create' ? idempotencyKeyRef.current : undefined
    );

    submittingRef.current = false;
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? 'Não foi possível salvar o produto.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      maxWidthClassName="max-w-xl"
      scrollable
      title={mode === 'create' ? 'Cadastrar produto' : 'Editar produto'}
      description={
        mode === 'create'
          ? 'SKU, código de barras e custo são opcionais. Se informar estoque inicial, ele será gravado como entrada rastreável.'
          : 'Para alterar o saldo atual de estoque, registre uma entrada, saída ou ajuste na tela de Estoque.'
      }
      footer={
        <>
          <Button variant="secondary" disabled={submitting} onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} loading={submitting} disabled={submitting}>
            {mode === 'create' ? 'Cadastrar produto' : 'Salvar alterações'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <Input
          label="Nome do produto"
          placeholder="Ex.: Pomada Modeladora, Óleo 5W30, Refrigerante lata"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFieldErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={fieldErrors.name}
          disabled={submitting}
          maxLength={120}
          required
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="Preço de venda (R$)"
            inputMode="decimal"
            placeholder="0,00"
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              setFieldErrors((prev) => ({ ...prev, price: undefined }));
            }}
            error={fieldErrors.price}
            disabled={submitting}
            required
          />

          <Input
            label="Custo (R$, opcional)"
            inputMode="decimal"
            placeholder="0,00"
            value={cost}
            onChange={(e) => {
              setCost(e.target.value);
              setFieldErrors((prev) => ({ ...prev, cost: undefined }));
            }}
            error={fieldErrors.cost}
            disabled={submitting}
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="SKU (opcional)"
            placeholder="Ex.: PROD-001"
            value={sku}
            onChange={(e) => {
              setSku(e.target.value);
              setFieldErrors((prev) => ({ ...prev, sku: undefined }));
            }}
            error={fieldErrors.sku}
            disabled={submitting}
            maxLength={64}
          />

          <Input
            label="Código de barras (opcional)"
            placeholder="EAN / GTIN"
            value={barcode}
            onChange={(e) => {
              setBarcode(e.target.value);
              setFieldErrors((prev) => ({ ...prev, barcode: undefined }));
            }}
            error={fieldErrors.barcode}
            disabled={submitting}
            maxLength={64}
          />
        </div>

        <Select
          label="Categoria (opcional)"
          options={categoryOptions}
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setFieldErrors((prev) => ({ ...prev, categoryId: undefined }));
          }}
          error={fieldErrors.categoryId}
          disabled={submitting}
        />

        <div className="rounded-md border border-[#262A33] bg-[#14161B] p-4">
          <label className="flex min-h-[44px] items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={trackInventory}
              onChange={(e) => setTrackInventory(e.target.checked)}
              disabled={submitting}
              className="mt-0.5 h-5 w-5 shrink-0 rounded border-[#363C49] bg-[#0B0C0F] accent-[#9DB38F]"
            />
            <span className="text-sm">
              <span className="block font-medium text-[#F4F4F5]">Controlar estoque deste produto</span>
              <span className="block text-xs text-[#9BA2B0]">
                Desmarque para itens sob demanda ou sem necessidade de saldo físico.
              </span>
            </span>
          </label>

          {trackInventory && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 border-t border-[#262A33] pt-4">
              <Input
                label="Estoque mínimo"
                inputMode="decimal"
                placeholder="0"
                value={minStockQuantity}
                onChange={(e) => {
                  setMinStockQuantity(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, minStockQuantity: undefined }));
                }}
                error={fieldErrors.minStockQuantity}
                disabled={submitting}
              />

              {mode === 'create' && (
                <Input
                  label="Saldo inicial (opcional)"
                  inputMode="decimal"
                  placeholder="0"
                  value={initialStock}
                  onChange={(e) => {
                    setInitialStock(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, initialStock: undefined }));
                  }}
                  error={fieldErrors.initialStock}
                  disabled={submitting}
                />
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="product-description" className="text-sm font-medium text-[#F4F4F5]">
              Descrição <span className="text-xs font-normal text-[#9BA2B0]">(opcional)</span>
            </label>
            <span className="text-[11px] tabular-nums text-[#9BA2B0]">{description.length}/1000</span>
          </div>
          <textarea
            id="product-description"
            rows={3}
            maxLength={1000}
            placeholder="Características gerais do produto."
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setFieldErrors((prev) => ({ ...prev, description: undefined }));
            }}
            disabled={submitting}
            className="w-full rounded-[10px] bg-[#0B0C0F] border border-[#262A33] hover:border-[#363C49] focus:border-[#B5BAC4] px-3.5 py-2.5 text-base md:text-sm text-[#F4F4F5] placeholder:text-[#9BA2B0] transition-colors focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] disabled:opacity-50 resize-y"
          />
          {fieldErrors.description && (
            <p className="text-xs text-[#F87171]" role="alert">
              {fieldErrors.description}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}
