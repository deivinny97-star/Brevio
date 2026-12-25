# Arquitetura de Preparação — Mercado Pago (Fase Futura)

> **Status atual:** **NÃO integrado / sem cobrança real.** A Edge Function `supabase/functions/mercadopago-webhook/index.ts` é intencionalmente inativa (`export {};`) até que a fase de pagamentos com sandbox seja iniciada.

---

## 1. Princípios de Segurança
- **Zero segredos no navegador:** `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` e `SUPABASE_SERVICE_ROLE_KEY` residem apenas nos secrets das Supabase Edge Functions (`supabase secrets set ...`).
- **Nunca confiar no payload bruto do webhook:** toda notificação exige:
  1. Validação HMAC-SHA256 do header `x-signature` (incluindo verificação de timestamp contra *replay attack*).
  2. Consulta **server-side** à API oficial do Mercado Pago usando `MERCADOPAGO_ACCESS_TOKEN` para confirmar o status real do pagamento/assinatura.
  3. Validação de `external_reference` / `business_id` antes de atualizar `public.subscriptions`.
- **Idempotência obrigatória:** registrar o identificador único do evento externo em tabela de eventos de cobrança (com `UNIQUE (provider, external_event_id)`) antes de aplicar transição de estado.
- **Falha fechada:** status externos desconhecidos mapeiam para `paused` (nunca `active`).

## 2. Fluxo Planejado (Ambiente Sandbox → Produção)
1. **Início de assinatura:** Edge Function autenticada recebe `{ businessId, planCode, idempotencyKey }`, valida via JWT/RLS se o solicitante é `owner` do estabelecimento, consulta preço real em `public.plans` (nunca confia no preço enviado pelo navegador) e cria a assinatura/preferência no Mercado Pago.
2. **Webhook:** `mercadopago-webhook` valida `x-signature`, confirma idempotência, busca o objeto real na API oficial, mapeia status via `mapMercadoPagoStatusToSubscription` e atualiza `public.subscriptions` com `service_role`.
3. **Reconciliação periódica:** job agendado consulta assinaturas em `past_due`/`paused`/`trialing` ou divergentes contra a API oficial para corrigir webhooks perdidos.
4. **Auditoria:** registrar apenas metadados não sensíveis (ID externo, plano, transição de status) em `public.audit_logs`. Nunca gravar dados de cartão ou PII do pagador.

## 3. Dependências Externas para Ativar a Fase de Pagamentos
- Conta Mercado Pago (primeiro **sandbox**, depois produção com CNPJ/conta oficial).
- `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET` configurados via `supabase secrets set`.
- URL HTTPS pública da Edge Function cadastrada no painel de webhooks do Mercado Pago.
- Tabela `billing_webhook_events` (migration aditiva futura) para idempotência persistida.
- Testes E2E em sandbox cobrindo aprovação, recusa, atraso, cancelamento, reentrega duplicada e assinatura HMAC inválida.
