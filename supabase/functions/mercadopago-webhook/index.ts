// ============================================================================
// BREVIO — Edge Function reservada para a FASE 6 (Mercado Pago Webhooks)
// ============================================================================
// Esta função NÃO processa pagamentos na Fase 1.
// Quando a Fase 6 for iniciada:
//   1. Configurar segredos exclusivamente via CLI:
//        supabase secrets set MERCADOPAGO_ACCESS_TOKEN=...
//        supabase secrets set MERCADOPAGO_WEBHOOK_SECRET=...
//   2. Validar assinatura HMAC do header `x-signature` do Mercado Pago.
//   3. Consultar o status real do pagamento/assinatura na API oficial antes
//      de atualizar `public.subscriptions` usando `SUPABASE_SERVICE_ROLE_KEY`.
//   4. Garantir idempotência por `external_subscription_id` e registrar evento
//      em `public.audit_logs` sem expor dados sensíveis do pagador.
// ============================================================================

export {};
