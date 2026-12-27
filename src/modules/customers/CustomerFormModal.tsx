import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert, Button, Input, Modal } from '@/src/components/ui';
import { validateCustomerForm } from '@/src/lib/validation';
import type { CustomerFormInput, CustomerRecord } from '@/src/types/domain';

const MAX_NOTES_LENGTH = 1000;

export function CustomerFormModal({
  open,
  mode,
  initialCustomer,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: 'create' | 'edit';
  initialCustomer?: CustomerRecord | null;
  onClose: () => void;
  onSubmit: (input: CustomerFormInput) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<'fullName' | 'phone' | 'email' | 'notes', string>>
  >({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const formId = useId();

  useEffect(() => {
    if (!open) return;
    if (mode === 'edit' && initialCustomer) {
      setFullName(initialCustomer.fullName);
      setPhone(initialCustomer.phone ?? '');
      setEmail(initialCustomer.email ?? '');
      setNotes(initialCustomer.notes ?? '');
    } else {
      setFullName('');
      setPhone('');
      setEmail('');
      setNotes('');
    }
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
    submittingRef.current = false;
  }, [open, mode, initialCustomer]);

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const clearFieldError = (field: 'fullName' | 'phone' | 'email' | 'notes') => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setFormError(null);
    const validation = validateCustomerForm({ fullName, phone, email, notes });
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      setFormError(validation.error ?? 'Verifique os campos destacados.');
      return;
    }

    setFieldErrors({});
    submittingRef.current = true;
    setSubmitting(true);

    const result = await onSubmit({ fullName, phone, email, notes });

    submittingRef.current = false;
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.error ?? 'Não foi possível salvar os dados do cliente.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      maxWidthClassName="max-w-lg"
      scrollable
      title={mode === 'create' ? 'Cadastrar cliente' : 'Editar cliente'}
      description={
        mode === 'create'
          ? 'Preencha apenas os dados essenciais para o atendimento.'
          : 'Atualize os dados do cliente neste estabelecimento.'
      }
      footer={
        <>
          <Button variant="secondary" disabled={submitting} onClick={handleClose}>
            Cancelar
          </Button>
          <Button type="submit" form={formId} loading={submitting} disabled={submitting}>
            {mode === 'create' ? 'Cadastrar cliente' : 'Salvar alterações'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <Input
          label="Nome do cliente"
          placeholder="Ex.: Mariana Souza"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            clearFieldError('fullName');
          }}
          error={fieldErrors.fullName}
          disabled={submitting}
          maxLength={120}
          required
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <Input
            label="Telefone (opcional)"
            type="tel"
            placeholder="(11) 99999-0000"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              clearFieldError('phone');
            }}
            error={fieldErrors.phone}
            disabled={submitting}
            maxLength={24}
          />

          <Input
            label="E-mail (opcional)"
            type="email"
            placeholder="cliente@exemplo.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearFieldError('email');
            }}
            error={fieldErrors.email}
            disabled={submitting}
            maxLength={160}
          />
        </div>

        <div className="flex flex-col gap-1.5 w-full">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="customer-notes"
              className="text-sm font-medium text-[#F4F4F5] leading-tight"
            >
              Observações <span className="text-xs font-normal text-[#9BA2B0]">(opcional)</span>
            </label>
            <span className="text-[11px] tabular-nums text-[#9BA2B0]">
              {notes.length}/{MAX_NOTES_LENGTH}
            </span>
          </div>
          <textarea
            id="customer-notes"
            rows={3}
            maxLength={MAX_NOTES_LENGTH}
            placeholder="Preferências de atendimento ou informações úteis (evite dados sensíveis desnecessários)."
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              clearFieldError('notes');
            }}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.notes)}
            className="w-full rounded-[10px] bg-[#0B0C0F] border border-[#262A33] hover:border-[#363C49] focus:border-[#B5BAC4] px-3.5 py-2.5 text-base md:text-sm text-[#F4F4F5] placeholder:text-[#9BA2B0] transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] focus-visible:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed resize-y"
          />
          {fieldErrors.notes && (
            <p className="text-xs text-[#F87171]" role="alert">
              {fieldErrors.notes}
            </p>
          )}
        </div>

      </form>
    </Modal>
  );
}
