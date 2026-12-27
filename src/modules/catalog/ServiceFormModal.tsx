import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Input, Modal, Select, type SelectOption } from '@/src/components/ui';
import { formatCentsToInput, validateServiceForm } from '@/src/lib/catalogValidation';
import type { CatalogCategoryRecord, ServiceFormInput, ServiceRecord } from '@/src/types/domain';

export function ServiceFormModal({
  open,
  mode,
  initialService,
  categories,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  initialService?: ServiceRecord | null;
  categories: CatalogCategoryRecord[];
  onClose: () => void;
  onSubmit: (input: ServiceFormInput) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'name' | 'description' | 'categoryId' | 'price' | 'durationMinutes', string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialService) {
      setName(initialService.name);
      setDescription(initialService.description ?? '');
      setCategoryId(initialService.categoryId ?? '');
      setPrice(formatCentsToInput(initialService.priceCents));
      setDurationMinutes(
        initialService.durationMinutes !== null ? String(initialService.durationMinutes) : ''
      );
    } else {
      setName('');
      setDescription('');
      setCategoryId('');
      setPrice('');
      setDurationMinutes('');
    }
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
    submittingRef.current = false;
  }, [open, mode, initialService]);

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
    const validation = validateServiceForm({
      name,
      description,
      categoryId,
      price,
      durationMinutes,
    });
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.error ?? 'Verifique os campos destacados.');
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setSubmitting(true);

    const result = await onSubmit({
      name,
      description,
      categoryId,
      price,
      durationMinutes,
    });

    submittingRef.current = false;
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? 'Não foi possível salvar o serviço.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      maxWidthClassName="max-w-lg"
      title={mode === 'create' ? 'Cadastrar serviço' : 'Editar serviço'}
      description="Serviços não exigem controle de estoque e ficam vinculados ao estabelecimento ativo."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <Input
          label="Nome do serviço"
          placeholder="Ex.: Corte masculino, Lavagem completa, Revisão básica"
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
            label="Preço (R$)"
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
            label="Duração estimada (min)"
            inputMode="numeric"
            placeholder="Ex.: 40 (opcional)"
            value={durationMinutes}
            onChange={(e) => {
              setDurationMinutes(e.target.value);
              setFieldErrors((prev) => ({ ...prev, durationMinutes: undefined }));
            }}
            error={fieldErrors.durationMinutes}
            disabled={submitting}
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

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="service-description" className="text-sm font-medium text-[#F4F4F5]">
              Descrição <span className="text-xs font-normal text-[#9BA2B0]">(opcional)</span>
            </label>
            <span className="text-[11px] tabular-nums text-[#9BA2B0]">{description.length}/1000</span>
          </div>
          <textarea
            id="service-description"
            rows={3}
            maxLength={1000}
            placeholder="Detalhes úteis para a equipe e futuro atendimento."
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

        <div className="flex items-center justify-end gap-3 border-t border-[#262A33] pt-4">
          <Button variant="secondary" disabled={submitting} onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={submitting} disabled={submitting}>
            {mode === 'create' ? 'Cadastrar serviço' : 'Salvar alterações'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
