/**
 * Módulo de serviços — contrato reservado para a Fase 4 (segmento piloto).
 * Tabela correspondente: public.services (isolada por business_id + RLS).
 */
export interface ServiceRecord {
  id: string;
  businessId: string;
  name: string;
  durationMinutes: number | null;
  priceCents: number;
  isActive: boolean;
}
