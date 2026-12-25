import type { SubscriptionStatus } from '@/src/types/domain';

/**
 * Contratos TypeScript de preparação para futura integração com o Mercado Pago.
 *
 * IMPORTANTE:
 * - NÃO executa cobranças, NÃO chama API externa e NÃO substitui o backend.
 * - Tokens privados (`MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`,
 *   `SUPABASE_SERVICE_ROLE_KEY`) existem EXCLUSIVAMENTE em Edge Functions / servidor.
 */

export type BillingProvider = 'mercadopago';

export type MercadoPagoExternalStatus =
  | 'pending'
  | 'authorized'
  | 'paused'
  | 'cancelled'
  | 'approved'
  | 'rejected'
  | 'refunded'
  | 'charged_back';

export interface BillingCheckoutRequest {
  businessId: string;
  planCode: 'starter' | 'pro' | 'enterprise';
  idempotencyKey: string;
}

export interface BillingCheckoutSession {
  provider: BillingProvider;
  externalReference: string;
  checkoutUrl: string;
  expiresAt: string;
}

export interface MercadoPagoWebhookEnvelope {
  id?: string | number;
  type?: string;
  action?: string;
  date_created?: string;
  data?: {
    id?: string | number;
  };
}

export interface VerifiedBillingReconciliation {
  provider: BillingProvider;
  externalEventId: string;
  externalSubscriptionId: string;
  businessId: string;
  planCode: 'starter' | 'pro' | 'enterprise';
  externalStatus: MercadoPagoExternalStatus;
  mappedStatus: SubscriptionStatus;
  verifiedAt: string;
}

/**
 * Mapeamento determinístico do status retornado pela API oficial do Mercado Pago
 * para o enum `public.subscription_status` da BREVIO.
 * Falha fechada (nunca ativa assinatura em status desconhecido).
 */
export function mapMercadoPagoStatusToSubscription(
  externalStatus: string | null | undefined
): SubscriptionStatus {
  switch ((externalStatus ?? '').trim().toLowerCase()) {
    case 'authorized':
    case 'approved':
      return 'active';
    case 'pending':
      return 'past_due';
    case 'paused':
      return 'paused';
    case 'cancelled':
    case 'canceled':
    case 'rejected':
    case 'refunded':
    case 'charged_back':
      return 'canceled';
    default:
      return 'paused';
  }
}
