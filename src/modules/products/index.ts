/**
 * Módulo de produtos — contrato reservado para a Fase 5 (expansão).
 * Tabela correspondente: public.products (isolada por business_id + RLS).
 */
export interface ProductRecord {
  id: string;
  businessId: string;
  sku: string | null;
  name: string;
  priceCents: number;
  stockQuantity: number;
  isActive: boolean;
}
