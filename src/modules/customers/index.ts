/**
 * Módulo de clientes — contrato reservado para a Fase 4 (segmento piloto).
 * Tabela correspondente: public.customers (isolada por business_id + RLS).
 */
export interface CustomerRecord {
  id: string;
  businessId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  consentMarketing: boolean;
}
