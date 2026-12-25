// ============================================================================
// BREVIO — Edge Function reservada para integração futura (Mercado Pago Webhooks)
// ============================================================================
// Esta função NÃO está ativa e NÃO processa pagamentos nem webhooks.
// Consulte docs/MERCADO_PAGO_ARCHITECTURE.md e src/services/billing/mercadoPagoContracts.ts.
// Quando a etapa de pagamentos (sandbox) for iniciada:
//   1. Configurar segredos exclusivamente via CLI:
//        supabase secrets set MERCADOPAGO_ACCESS_TOKEN=...
//        supabase secrets set MERCADOPAGO_WEBHOOK_SECRET=...
//   2. Validar assinatura HMAC do header `x-signature` (com janela anti-replay).
//   3. Consultar o status real do pagamento/assinatura na API oficial antes
//      de atualizar `public.subscriptions` usando `SUPABASE_SERVICE_ROLE_KEY`.
//   4. Garantir idempotência por evento externo e registrar apenas metadados
//      não sensíveis em `public.audit_logs`.
// ============================================================================

export {};
