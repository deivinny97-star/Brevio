import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Input, Modal, Select, type SelectOption } from '@/src/components/ui';
import { validateCategoryForm } from '@/src/lib/catalogValidation';
import {
  CATEGORY_SCOPE_LABELS,
  type CatalogCategoryFormInput,
  type CatalogCategoryRecord,
  type CatalogCategoryScope,
} from '@/src/types/domain';

const SCOPE_OPTIONS: SelectOption[] = [
  { value: 'both', label: CATEGORY_SCOPE_LABELS.both },
  { value: 'service', label: CATEGORY_SCOPE_LABELS.service },
  { value: 'product', label: CATEGORY_SCOPE_LABELS.product },
];

export function CategoryFormModal({
  open,
  mode,
  initialCategory,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  initialCategory?: CatalogCategoryRecord | null;
  onClose: () => void;
  onSubmit: (input: CatalogCategoryFormInput) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [scope, setScope] = useState<CatalogCategoryScope>('both');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'name' | 'description' | 'scope', string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialCategory) {
      setName(initialCategory.name);
      setDescription(initialCategory.description ?? '');
      setScope(initialCategory.scope);
    } else {
      setName('');
      setDescription('');
      setScope('both');
    }
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
    submittingRef.current = false;
  }, [open, mode, initialCategory]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setFormError(null);
    const validation = validateCategoryForm({ name, description, scope });
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.error ?? 'Verifique os campos destacados.');
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setSubmitting(true);

    const result = await onSubmit({ name, description, scope });

    submittingRef.current = false;
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? 'Não foi possível salvar a categoria.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      maxWidthClassName="max-w-lg"
      title={mode === 'create' ? 'Nova categoria' : 'Editar categoria'}
      description="Organize serviços e produtos exclusivamente deste estabelecimento."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <Input
          label="Nome da categoria"
          placeholder="Ex.: Cortes, Bebidas, Acessórios"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setFieldErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={fieldErrors.name}
          disabled={submitting}
          maxLength={80}
          required
        />

        <Select
          label="Aplicável a"
          options={SCOPE_OPTIONS}
          value={scope}
          onChange={(e) => setScope(e.target.value as CatalogCategoryScope)}
          error={fieldErrors.scope}
          disabled={submitting}
        />

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="category-description" className="text-sm font-medium text-[#F4F4F5]">
              Descrição <span className="text-xs font-normal text-[#9BA2B0]">(opcional)</span>
            </label>
            <span className="text-[11px] tabular-nums text-[#9BA2B0]">{description.length}/400</span>
          </div>
          <textarea
            id="category-description"
            rows={3}
            maxLength={400}
            placeholder="Ajuda rápida para identificar quais itens pertencem a esta categoria."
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
            {mode === 'create' ? 'Criar categoria' : 'Salvar alterações'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
