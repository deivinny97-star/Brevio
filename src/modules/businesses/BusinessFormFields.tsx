import { Input, Select } from '@/src/components/ui';
import { SEGMENT_REGISTRY, getSegmentBySlug } from '@/src/segments/registry';
import { getSegmentOperationalCategory } from '@/src/lib/permissions';
import { BRAZILIAN_STATES } from '@/src/lib/validation';
import type { SegmentSlug } from '@/src/types/domain';

export interface BusinessFormValues {
  name: string;
  segmentSlug: SegmentSlug | '';
  description: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
}

const STATE_OPTIONS = BRAZILIAN_STATES.map((uf) => ({ value: uf, label: uf }));
const SEGMENT_OPTIONS = SEGMENT_REGISTRY.map((segment) => ({
  value: segment.slug,
  label: segment.name,
}));

export function BusinessFormFields({
  values,
  onChange,
  disabled = false,
  segmentDisabled = false,
  segmentHelperText,
  fieldErrors = {},
}: {
  values: BusinessFormValues;
  onChange: <K extends keyof BusinessFormValues>(field: K, value: BusinessFormValues[K]) => void;
  disabled?: boolean;
  segmentDisabled?: boolean;
  segmentHelperText?: string;
  fieldErrors?: Partial<Record<keyof BusinessFormValues, string>>;
}) {
  const selectedSegment = getSegmentBySlug(values.segmentSlug || null);
  const operationalCategory = getSegmentOperationalCategory(selectedSegment);

  return (
    <div className="flex flex-col gap-5">
      <Input
        label="Nome do estabelecimento"
        placeholder="Ex.: Barbearia Central"
        value={values.name}
        onChange={(e) => onChange('name', e.target.value)}
        error={fieldErrors.name}
        disabled={disabled}
        maxLength={120}
        required
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <Select
          label="Segmento"
          placeholder="Selecione um segmento"
          options={SEGMENT_OPTIONS}
          value={values.segmentSlug}
          onChange={(e) => onChange('segmentSlug', e.target.value as SegmentSlug | '')}
          error={fieldErrors.segmentSlug}
          helperText={segmentHelperText}
          disabled={disabled || segmentDisabled}
          required
        />

        <Input
          label="Categoria operacional"
          value={operationalCategory ?? 'Definida automaticamente pelo segmento'}
          readOnly
          disabled
          helperText="Classificação informativa derivada do segmento escolhido."
        />
      </div>

      <div className="flex flex-col gap-1.5 w-full">
        <label htmlFor="business-description" className="text-sm font-medium text-[#F4F4F5] leading-tight">
          Descrição <span className="text-xs font-normal text-[#9BA2B0]">(opcional)</span>
        </label>
        <textarea
          id="business-description"
          rows={3}
          maxLength={500}
          placeholder="Resumo curto dos serviços, produtos ou estilo de atendimento do estabelecimento."
          value={values.description}
          onChange={(e) => onChange('description', e.target.value)}
          disabled={disabled}
          aria-invalid={Boolean(fieldErrors.description)}
          className="w-full rounded-[10px] bg-[#0B0C0F] border border-[#262A33] hover:border-[#363C49] focus:border-[#B5BAC4] px-3.5 py-2.5 text-base md:text-sm text-[#F4F4F5] placeholder:text-[#9BA2B0] transition-colors duration-150 focus:outline-none focus-visible:outline-2 focus-visible:outline-[#B5BAC4] focus-visible:outline-offset-0 disabled:opacity-50 disabled:cursor-not-allowed resize-y"
        />
        {fieldErrors.description && (
          <p className="text-xs text-[#F87171]" role="alert">
            {fieldErrors.description}
          </p>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label="Telefone comercial"
          type="tel"
          placeholder="(11) 99999-0000"
          value={values.phone}
          onChange={(e) => onChange('phone', e.target.value)}
          error={fieldErrors.phone}
          disabled={disabled}
        />
        <Input
          label="E-mail comercial"
          type="email"
          placeholder="contato@empresa.com.br"
          value={values.email}
          onChange={(e) => onChange('email', e.target.value)}
          error={fieldErrors.email}
          disabled={disabled}
        />
      </div>

      <Input
        label="Endereço"
        placeholder="Rua, número e complemento (opcional)"
        value={values.address}
        onChange={(e) => onChange('address', e.target.value)}
        error={fieldErrors.address}
        disabled={disabled}
        maxLength={200}
      />

      <div className="grid gap-5 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <Input
            label="Cidade"
            placeholder="São Paulo"
            value={values.city}
            onChange={(e) => onChange('city', e.target.value)}
            error={fieldErrors.city}
            disabled={disabled}
            maxLength={100}
          />
        </div>
        <Select
          label="Estado"
          placeholder="UF"
          options={STATE_OPTIONS}
          value={values.state}
          onChange={(e) => onChange('state', e.target.value)}
          error={fieldErrors.state}
          disabled={disabled}
        />
        <Input
          label="CEP"
          placeholder="00000-000"
          inputMode="numeric"
          maxLength={9}
          value={values.postalCode}
          onChange={(e) => onChange('postalCode', e.target.value)}
          error={fieldErrors.postalCode}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
