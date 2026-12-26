# SECURITY_PRIVACY_STANDARD.md — Segurança, Privacidade e LGPD

Este documento consolida os padrões obrigatórios de segurança técnica, gestão de cookies, consentimento e governança de dados pessoais da **BREVIO** (referências: Lei nº 13.709/2018 — LGPD, guias da ANPD, OWASP Web/API Security e documentação oficial do Supabase).

## 1. Autenticação e Sessões

- Utilizar exclusivamente **Supabase Auth** para cadastro, login, logout, confirmação de e-mail e recuperação/redefinição de senha (`/recuperar-senha` e `/redefinir-senha`).
- Nunca armazenar senhas em texto puro nem expor tokens em URLs ou logs; em `/redefinir-senha`, parâmetros sensíveis de URL são removidos via `history.replaceState` após a leitura pelo SDK.
- Proteger todas as rotas privadas e de configuração (`/painel`, `/configuracoes`, `/configuracao/segmento`, `/configuracao/estabelecimento`) com `ProtectedRoute` operando em *fail closed* (estado de carregamento sem renderizar conteúdo protegido e redirecionamento seguro para `/entrar`).
- Validar todos os redirecionamentos pós-login com `sanitizeRedirectPath` para bloquear *open redirects* externos, URLs relativas a protocolo (`//`), barras invertidas e loops em rotas de autenticação.
- `AuthProvider` centraliza `getSession()` e `onAuthStateChange` com prevenção de *race condition*, expiração de sessão, rastreamento de `PASSWORD_RECOVERY`, encerramento local garantido no `signOut()` e tratamento seguro de erros sem vazar detalhes internos.
- `ProtectedRoute` é apenas a camada de interface; a autorização real e o isolamento de dados continuam sendo impostos no PostgreSQL via RLS.
- Avaliar MFA (autenticação multifator) para contas administrativas e operações críticas em fases futuras.

## 2. Autorização e Isolamento Multi-Tenant

- Controle de acesso baseado em papéis via `public.business_members`: `owner` (proprietário), `manager` (gerente) e `staff` (funcionário).
- Princípio do menor privilégio e negação por padrão (*deny by default*).
- Todas as tabelas pertencentes a estabelecimentos devem possuir `business_id` e **Row Level Security (RLS)** habilitado.
- Funções auxiliares `SECURITY DEFINER` (`is_business_member`, `has_business_role`) devem sempre fixar `SET search_path = public`.
- Integridade multi-tenant reforçada na migration `20260102000000_harden_rls_and_integrity.sql`:
  - Chave estrangeira composta `(customer_id, business_id)` + check RLS em `transactions` e imutabilidade de `business_id` em tabelas de tenant.
  - Somente `owner` pode alterar `owner_id`, `segment_id` ou `is_active` em `businesses`.
  - Vínculo inicial de `owner` em `business_members` criado atomicamente por trigger `AFTER INSERT` em `businesses`.
  - Proteção concorrente (`SELECT ... FOR UPDATE`) impedindo remoção ou rebaixamento do último `owner` ativo.
  - `profiles.email` protegido contra edição direta pela API e sincronizado exclusivamente via trigger a partir de `auth.users.email` (reforçado em `20260110000000_fix_profile_email_sync_trigger.sql`: exige `current_user` privilegiado real + correspondência exata com `auth.users.email`, sem `session_user`, `auth.uid() is null` ou variáveis de sessão manipuláveis).
- **Endurecimento complementar da Etapa F1 (`20260103000000_stage_f1_businesses_core.sql`):**
  - Colunas opcionais `description`, `address` e `postal_code` em `public.businesses` com constraints de formato (`chk_businesses_state_uf` e `chk_businesses_postal_code_digits`).
  - `set search_path = public` explicitado também nas funções `SECURITY INVOKER` (`set_updated_at`, `prevent_business_id_change`, `prevent_business_member_reassignment`, `protect_profile_identity_fields`).
  - Padronização de checagem privilegiada para `auth.uid() is null and session_user in ('postgres', 'supabase_admin')` em `protect_profile_identity_fields()` (alinhado com `protect_business_sensitive_fields()`).
  - RPC transacional `public.create_business_with_owner(...)` (`SECURITY DEFINER`, `search_path = public`, `EXECUTE` revogado de `public`/`anon` e concedido apenas a `authenticated`) garantindo resolução server-side do `segment_slug`, validação de entrada e criação atômica de `businesses` + vínculo `owner`.
  - RPC `public.get_business_members(target_business_id)` (`SECURITY DEFINER`, `search_path = public`, `EXECUTE` apenas para `authenticated`) exigindo pertinência ativa e ocultando e-mails de terceiros para `staff`.
  - Consultas de estabelecimentos no frontend selecionam explicitamente apenas colunas operacionais (nunca `document_number` nem `internal_group`).
- **Endurecimento do módulo de clientes — Etapa F2 (`20260104000000_stage_f2_customers_module.sql`):**
  - Arquivamento lógico (`is_active` + `archived_at`) com trigger `sync_customer_archive_timestamp()`, preservando futuras relações sem exclusão física na interface operacional.
  - Minimização de dados e constraints de formato/tamanho: nome obrigatório (2–120 caracteres), telefone/e-mail/observações (≤ 1000 caracteres) opcionais; sem coleta de CPF ou endereço no cadastro compartilhado.
  - Menor privilégio RLS em `public.customers`: `SELECT` e `INSERT` para membros ativos (`owner`, `manager`, `staff`); `UPDATE` (edição e arquivamento/reativação) restrito a `owner` e `manager`; `DELETE` físico excepcional restrito exclusivamente a `owner`.
  - Auditoria de arquivamento/reativação (`log_customer_status_change`) sem armazenar nome, telefone, e-mail ou observações em `audit_logs`.
  - Pesquisa, filtro e paginação no servidor via RPC `public.search_business_customers` (`SECURITY INVOKER`, parâmetros nativos SQL, escape de `%`/`_`/`\`), evitando concatenação de filtros PostgREST e garantindo aplicação integral do RLS.
  - Acesso direto por URL (`/painel/clientes/:customerId`) valida formato UUID e escopo `business_id` ativo, recusando registros de outros estabelecimentos.
- **Endurecimento de catálogo e estoque — Etapa F3 (`20260105000000_stage_f3_catalog_and_inventory.sql`):**
  - Novas tabelas multi-tenant com RLS habilitado: `public.catalog_categories` e `public.inventory_movements` (totalizando 13 tabelas no schema).
  - Chaves estrangeiras compostas por `(id, business_id)` vinculando `services.category_id`, `products.category_id` e `inventory_movements.product_id` exclusivamente ao mesmo estabelecimento.
  - Menor privilégio RLS: `staff` tem acesso somente leitura a categorias, serviços, produtos, saldos e histórico; criação/edição/desativação e movimentações manuais de estoque são restritas a `owner` e `manager`; exclusão física de categorias, serviços e produtos é restrita exclusivamente a `owner` (nunca exposta na interface).
  - Proteção de integridade de estoque: trigger `protect_product_stock_quantity()` bloqueia escrita direta em `products.stock_quantity` pela API; toda alteração de saldo passa pelas RPCs atômicas `record_inventory_movement()` e `create_product_with_initial_stock()` com lock `SELECT ... FOR UPDATE`, cálculo exclusivo no servidor, bloqueio de saldo negativo e chave de idempotência (`uq_inventory_movements_business_idempotency`).
  - Histórico imutável: `public.inventory_movements` bloqueia `UPDATE` e `DELETE` via trigger e impede exclusão física de produtos com histórico (`ON DELETE RESTRICT`).
  - `get_business_inventory_movements()` (`SECURITY DEFINER`, `search_path = public`) valida pertinência ao estabelecimento e expõe apenas o nome exibível do responsável (sem e-mail, telefone ou dados sensíveis).
- **Endurecimento de dashboards e módulos operacionais — Etapas F4 e F5 (`20260106000000_stage_f4_f5_operations_and_dashboards.sql`):**
  - 17 novas tabelas multi-tenant com RLS habilitado (`business_hours`, `business_unavailable_dates`, `professionals`, `professional_availability`, `customer_pets`, `customer_vehicles`, `appointments`, `appointment_items`, `product_variants`, `sales`, `sale_items`, `work_orders`, `work_order_items`, `dining_tables`, `product_modifiers`, `food_orders`, `food_order_items`), totalizando **30 tabelas**.
  - Integridade e menor privilégio: extensão `btree_gist` com constraint `EXCLUDE` impedindo agendamentos sobrepostos para o mesmo profissional; trigger `protect_variant_stock_quantity()` bloqueando escrita direta em `product_variants.stock_quantity`; 13 RPCs `SECURITY DEFINER` com `search_path = public`, `EXECUTE` revogado de `public`/`anon` e concedido somente a `authenticated`, recalculando preços, durações, totais e estornos exclusivamente no servidor.
  - Minimização de dados e limites de escopo: `payment_method` apenas registra o meio informado pelo operador (sem armazenamento de dados de cartão nem gateway de pagamento); atendimentos de estética e pet shops registram apenas observações operacionais (sem prontuários clínicos, diagnósticos ou prescrições).
  - Restrição por papel (`staff` vs. `owner`/`manager`): descontos e cancelamentos de vendas/ordens/pedidos/agendamentos confirmados, configuração de horários/feriados, mesas e complementos permanecem restritos a `owner` e `manager`.
- **Endurecimento de relatórios, alertas e auditoria imutável — Etapa F6 (`20260107000000_stage_f6_reports_and_audit.sql`):**
  - Trilha `public.audit_logs` tornada imutável via trigger `trg_audit_logs_immutable` (`BEFORE UPDATE OR DELETE` levantando exceção `42501`).
  - Auditoria de alterações de preço/status estendida para `product_variants` e `product_modifiers` (`log_variant_and_modifier_changes()`).
  - 4 RPCs `SECURITY DEFINER` com `search_path = public`, `EXECUTE` revogado de `public`/`anon` e concedido somente a `authenticated`: `get_business_report_data` (restrita a `owner`/`manager`), `get_business_audit_logs` (restrita a `owner`/`manager`), `log_report_export_audit` (restrita a `owner`/`manager`) e `get_business_operational_alerts` (membros ativos).
  - Proteção contra *CSV/Formula Injection* (`sanitizeCsvCell` neutralizando `=`, `+`, `-`, `@`, `\t`, `\r` com prefixo `'`), UTF-8 BOM, delimitador `;`, minimização de dados pessoais nas exportações e impressão/PDF nativa via `window.print()` sem `window.open`.
- **Endurecimento e correções de integridade — Etapa H1 (`20260108000000` e `20260109000000`):**
  - (H1.1) Criação atômica de variação de produto com saldo inicial via RPC `create_product_variant_with_initial_stock` (`SECURITY DEFINER`, `search_path = public`, `EXECUTE` apenas para `authenticated`, `owner`/`manager`, rollback transacional completo em caso de erro e suporte a idempotência).
  - (H1.2) Proteção contra enumeração de e-mails no cadastro (`AuthProvider.signUp`, `errors.ts` e `RegisterPage.tsx`): respostas públicas genéricas e indistinguíveis tanto para `identities` vazio quanto para erros explícitos de conta já existente, preservando erros de validação de formato e falhas reais de rede/provedor.
  - (H1.3) Erros em consultas auxiliares (`Promise.all`) em `salesService`, `workOrdersService`, `foodOrdersService`, `appointmentsService` e `AppointmentsPage` retornam erro explícito em vez de listas vazias silenciosas.
  - (H1.4) `businessMembersService.ts` valida UUIDs/papéis e exige exatamente 1 linha retornada (`.select('id')`) em `updateMemberRole`, `setMemberActiveStatus` e `removeBusinessMember`.
  - (H1.5) `create_appointment_atomic()` rejeita IDs de serviços nulos, duplicados, inexistentes, inativos ou de outro estabelecimento, compara a contagem recebida com a validada, impede agendamentos parciais, valida `duration_override` e mantém cálculo exclusivo de duração/valor no servidor.
  - (H1.6) Constraints compostas `UNIQUE (id, business_id, customer_id)` em `customer_pets` e `customer_vehicles` e FKs compostas em `appointments` e `work_orders` garantem no banco que pets/veículos pertencem ao mesmo cliente e estabelecimento (inclusive contra `UPDATE` direto).
  - (H1.7) `assert_appointment_availability()` opera em *fail closed*: bloqueia agendamentos quando `business_hours` não está configurado para o dia da semana ou quando uma agenda individual parcial de profissional omite o dia solicitado (enquanto profissionais sem nenhum registro individual herdam o expediente validado do estabelecimento).
  - (H1.8) Tabela `public.appointment_queue_counters` (RLS somente leitura para membros; escrita apenas via função interna `SECURITY DEFINER`), coluna `appointments.queue_date` e índice único `uq_appointments_business_queue_date_number` eliminam corrida em `MAX(queue_number) + 1` (totalizando **31 tabelas** no schema).
- **Controles de autenticação, sessão e cabeçalhos — Etapa H3:**
  - (6.1 MFA) Serviço `src/services/auth/mfaService.ts` integrado ao **Supabase Auth TOTP** real (sem simulação): cadastro, exibição segura de QR code (somente `data:image/svg+xml`), verificação de 6 dígitos e remoção em `/configuracoes`, desafio `aal1 → aal2` em `/entrar` e bloqueio *fail closed* em `ProtectedRoute` quando `mfaRequired` está ativo. *Nota:* políticas RLS que exijam `(auth.jwt()->>'aal') = 'aal2'` para operações críticas podem ser adicionadas caso MFA obrigatório seja ativado para `owner`.
  - (6.3 Sessões) Sincronização entre abas via evento `storage` em `AuthProvider.tsx`, exibição da expiração do token e ações reais de **Encerrar outras sessões** (`signOut({ scope: 'others' })`) e **Sair deste dispositivo** em `/configuracoes`.
  - (6.4 Cabeçalhos HTTP) Arquivos `public/_headers` (Cloudflare Pages/Netlify) e `vercel.json` (Vercel) definindo CSP compatível com Supabase HTTPS/WSS, Google Fonts, GA4 e QR code SVG `data:`, além de HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` e `Permissions-Policy`.
  - (6.2 / 6.5 / 6.6 / 6.7 — dependem de infraestrutura externa) Proteção contra força bruta, rate limiting server-side e CAPTCHA (Turnstile/hCaptcha) devem ser configurados diretamente no Supabase Auth e gateway/CDN (evitando bloqueios frágeis apenas no navegador). Eventos recomendados para futuros alertas de segurança (sem registrar senhas, tokens ou segredos): falhas repetidas de login/MFA, troca de `owner`, remoção/rebaixamento de membros, exportações de relatórios, alteração de preços/estoque crítico e erros 5xx/RPC.
- **Pendências remanescentes de auditoria (validar ao conectar Supabase real):**
  - `businesses.document_number` (CNPJ/CPF) ainda permanece na tabela `public.businesses` legível por `staff` via acesso direto à API caso seja preenchido no futuro; planejar separação de coluna/tabela antes de ativar coleta de CNPJ/CPF.
  - `sale_items` valida `variant.product_id = product_id` via RPC `create_sale_atomic`, mas não possui FK composta `(variant_id, product_id, business_id)` caso haja escrita privilegiada fora da RPC.
  - `segments.internal_group` (`A/B/C/D`) não é exibido nem consultado na interface, mas existe na leitura pública de `public.segments` via API (baixo risco — metadado arquitetural, sem dados pessoais).
  - Convites por e-mail para membros não estão implementados na Etapa F1 (exigem Edge Function autenticada, SMTP e tabela de tokens com expiração).
  - Exclusão definitiva/anonimização LGPD de dados de clientes permanecem pendentes (exigem política formal de retenção e revisão jurídica). A exportação pessoal parcial do próprio titular (perfil e vínculos via RLS) foi preparada na Etapa H4.2 em `src/services/privacy/dataExportService.ts` e integrada em `/configuracoes`.
- Nunca confiar em IDs de estabelecimento, permissões ou status de assinatura enviados apenas pelo navegador.

## 3. Proteção de APIs, Edge Functions e Pagamentos

- Validar toda entrada no cliente (experiência do usuário) e no servidor (segurança real).
- Tratar erros de forma genérica para o usuário final, sem vazar SQL, stack traces, nomes de tabelas ou segredos.
- **Mercado Pago (preparação inativa — Fase 6):** contratos em `src/services/billing/mercadoPagoContracts.ts`, arquitetura em `docs/MERCADO_PAGO_ARCHITECTURE.md` e placeholder inativo em `supabase/functions/mercadopago-webhook/index.ts` (`export {};`). Cobranças e webhooks devem executar apenas em Supabase Edge Functions com validação HMAC (`x-signature`), consulta à API oficial antes de atualizar `public.subscriptions` e idempotência por identificador externo.
- Aplicar limites de requisição (*rate limiting*) em fluxos sensíveis (login, recuperação de senha, webhooks).

## 4. Gestão de Segredos

- Jamais expor `SUPABASE_SERVICE_ROLE_KEY`, `MERCADOPAGO_ACCESS_TOKEN` ou `MERCADOPAGO_WEBHOOK_SECRET` em variáveis `VITE_*`, no navegador ou no repositório GitHub.
- Utilizar apenas variáveis públicas (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, e futuramente `VITE_GA_MEASUREMENT_ID`) no frontend.
- Manter `.env.example` atualizado somente com placeholders, nunca com credenciais reais.

## 5. Monitoramento, Auditoria e Armazenamento

- Registrar operações administrativas relevantes em `public.audit_logs` sem gravar senhas, tokens ou dados pessoais sensíveis desnecessários.
- Proteger futuros arquivos no Supabase Storage com buckets privados e URLs assinadas de curta duração (regras documentadas em `docs/DATA_RETENTION_AND_CONTINUITY.md`).
- Política de retenção, exclusão, exportação pessoal parcial, expectativas de backups Supabase e procedimento de restauração isolada estão documentados em `docs/DATA_RETENTION_AND_CONTINUITY.md` (sem afirmar backups ativos até contratação/validação real).
- Plano de resposta a incidentes (severidades P1–P4, contenção, investigação e comunicação LGPD art. 48) está documentado em `docs/INCIDENT_RESPONSE_PLAN.md`.

## 6. Cookies, Consentimento e Google Analytics 4

- Classificação obrigatória:
  1. **Necessários** (sempre ativos): sessão de autenticação Supabase (quando configurada) e armazenamento local da preferência de consentimento (`brevio_cookie_consent_v1`).
  2. **Funcionais** (opcionais): preferências de fluxo e seleção de segmento (`brevio_selected_segment_draft`).
  3. **Analíticos** (opcionais): Google Analytics 4 (apenas se `VITE_GA_MEASUREMENT_ID` estiver definido e mediante consentimento explícito).
  4. **Publicitários** (opcionais): atualmente nenhum rastreador publicitário está integrado.
- O banner de consentimento deve oferecer **Aceitar todos**, **Rejeitar não necessários** e **Personalizar** com igual peso visual.
- Não presumir consentimento por simples navegação e nunca carregar GA4 antes da autorização explícita.
- Utilizar **Google Consent Mode v2** iniciando `analytics_storage`, `ad_storage`, `ad_user_data` e `ad_personalization` como `denied`.
- Configurar `gtag('config', id, { send_page_view: false, anonymize_ip: true })` e controlar visualizações SPA exclusivamente via `AnalyticsTracker` com `ROUTE_CLASSIFICATION` (*deny by default*).
- Ativar o kill-switch oficial `window['ga-disable-' + measurementId]` sempre que o consentimento analítico for negado/revogado ou quando o usuário acessar rotas privadas (`/painel`, `/configuracoes`, `/configuracao/*`), de autenticação (`/entrar`, `/criar-conta`, `/recuperar-senha`, `/redefinir-senha`), internas (`/confirmacao`, `/design-system`) ou desconhecidas.
- Restringir parâmetros de eventos por allowlist (`cta_location`, `cta_target`, `plan_code`, `form_name`), removendo e-mails, query strings, fragmentos hash, tokens e identificadores pessoais/empresariais.
- Monitoramento de erros centralizado em `src/services/monitoring/errorMonitor.ts` (`ErrorBoundary` + `unhandledrejection` + `window.error`), com sanitização de mensagens e sem envio de erros ou stack traces ao GA4. Nenhuma ferramenta externa (ex.: Sentry) está conectada nesta etapa.
- Permitir revogação e alteração a qualquer momento pelo link **Preferências de cookies** no rodapé e na página `/cookies`.

## 7. Governança LGPD e Revisão Humana

- Princípios observados na arquitetura: finalidade, adequação, necessidade, transparência, segurança, prevenção, livre acesso, qualidade e prestação de contas.
- Pendências obrigatórias de revisão humana/jurídica antes do lançamento comercial:
  - Revisão final da Política de Privacidade (`/privacidade`) e da Política de Cookies (`/cookies`) por assessoria jurídica.
  - Definição dos papéis de controlador/operador entre BREVIO e clientes empresariais nos contratos (DPA).
  - Definição do canal oficial do Encarregado (DPO) e prazos operacionais para solicitações dos titulares.
  - Avaliação de transferência internacional de dados conforme infraestrutura escolhida (Supabase / Google).
  - Registro formal de bases legais para cada atividade de tratamento.

> O código implementa controles técnicos alinhados às boas práticas, mas **não substitui** assessoria jurídica nem representa certificação formal de conformidade.
