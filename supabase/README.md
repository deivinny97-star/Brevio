# Configuração Segura do Supabase — BREVIO

Nenhuma credencial do Supabase é inventada ou armazenada no código-fonte.

## Passo 1 — Criar o projeto no Supabase
1. Acesse [supabase.com](https://supabase.com) e crie um projeto PostgreSQL (15+).
2. Em **Project Settings → API**, copie apenas:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public key` → `VITE_SUPABASE_ANON_KEY`

> **Atenção de segurança:** jamais coloque a chave `service_role` em variáveis `VITE_*`, no navegador ou no GitHub.

## Passo 2 — Definir variáveis de ambiente
Configure no painel **Secrets** (ou `.env` local):

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-chave-anon-publica
```

## Passo 3 — Aplicar as migrations em ordem
Execute no **SQL Editor** do Supabase (ou via `supabase db push`):

1. `supabase/migrations/20260101000000_phase1_foundation.sql`
   - Cria as 11 entidades iniciais com UUIDs, timestamps, RLS inicial, `handle_new_user` e catálogos públicos (`segments` e `plans`).
2. `supabase/migrations/20260102000000_harden_rls_and_integrity.sql`
   - Aplica chave estrangeira composta `(customer_id, business_id)` em `transactions`, imutabilidade de `business_id`, proteção de `owner_id`/`segment_id`/`is_active` contra alterações por `manager`, criação atômica do proprietário em `business_members`, proteção concorrente do último `owner` (`FOR UPDATE`), proteção/sincronização de `profiles.email` com `auth.users.email` e triggers de `audit_logs`.
3. `supabase/migrations/20260103000000_stage_f1_businesses_core.sql`
   - Núcleo de estabelecimentos, RPC `create_business_with_owner` e `get_business_members` com menor privilégio.
4. `supabase/migrations/20260104000000_stage_f2_customers_module.sql`
   - Módulo de clientes com arquivamento lógico, busca segura `search_business_customers` e auditoria sem PII.
5. `supabase/migrations/20260105000000_stage_f3_catalog_and_inventory.sql`
   - Categorias, serviços, produtos, histórico imutável de estoque (`inventory_movements`) e RPCs atômicas.
6. `supabase/migrations/20260106000000_stage_f4_f5_operations_and_dashboards.sql`
   - +17 tabelas multi-tenant (total: 30 tabelas), `btree_gist` anti-conflito de agenda, RPCs atômicas dos 12 segmentos e `get_business_dashboard_summary`.
7. `supabase/migrations/20260107000000_stage_f6_reports_and_audit.sql`
   - Imutabilidade de `audit_logs`, auditoria de variações/modificadores, correção `t.type` em `transactions` e 4 RPCs de relatórios/alertas/auditoria.
8. `supabase/migrations/20260108000000_stage_h1_integrity_and_atomic_variants.sql`
   - RPC transacional `create_product_variant_with_initial_stock` garantindo atomicidade entre cadastro de variação e estoque inicial (Etapa H1.1).
9. `supabase/migrations/20260109000000_stage_h1_5_to_h1_8_appointments_integrity.sql`
   - Validação completa de serviços em `create_appointment_atomic()` (H1.5), FKs compostas `(id, business_id, customer_id)` entre pets/veículos/clientes (H1.6), disponibilidade fail-closed em `assert_appointment_availability()` (H1.7) e contador atômico diário de fila (`appointment_queue_counters` + índice único, H1.8).
10. `supabase/migrations/20260110000000_fix_profile_email_sync_trigger.sql`
   - Corrige a sincronização confiável `auth.users.email` → `public.profiles.email` (`protect_profile_identity_fields()` + `handle_auth_user_email_updated()`), removendo a dependência incorreta de `session_user` / `auth.uid() is null` e exigindo `current_user` privilegiado + correspondência exata com `auth.users.email` (sem GUCs manipuláveis).

## Passo 4 — Executar as suítes de testes SQL (pgTAP — ambiente de testes)
Com as **10 migrations** aplicadas em um projeto Supabase de testes ou PostgreSQL local (com extensão `pgtap` habilitada em `extensions`), execute todas as 8 suítes via `supabase test db` ou `bash supabase/tests/run_psql_tests.sh` (`psql -v ON_ERROR_STOP=1` — veja `supabase/tests/README.md`).

> **Formato pgTAP:** todas as 8 suítes agora emitem `BEGIN; SELECT plan(N); ... SELECT * FROM finish(); ROLLBACK;` (com `RESET ROLE` antes de `ok(...)`), totalizando **131 assertions planejadas**. A execução real em PostgreSQL/Supabase permanece pendente.

1. `supabase/tests/rls_security_tests.sql` (`plan(21)`)
2. `supabase/tests/stage_f1_multi_tenant_tests.sql` (`plan(13)`)
3. `supabase/tests/stage_f2_customers_tests.sql` (`plan(15)`)
4. `supabase/tests/stage_f3_catalog_inventory_tests.sql` (`plan(21)`)
5. `supabase/tests/stage_f4_f5_operations_tests.sql` (`plan(18)`)
6. `supabase/tests/stage_f6_reports_and_audit_tests.sql` (`plan(9)`)
7. `supabase/tests/stage_h1_integrity_tests.sql` (`plan(13)`)
8. `supabase/tests/stage_h1_5_to_h1_8_tests.sql` (`plan(21)`)

## Passo 5 — Autenticação, MFA, Proteção contra Abuso e Redirect URLs
Em **Authentication → URL Configuration** no painel do Supabase:
1. Defina **Site URL** com a URL base da aplicação (ex.: `https://sua-url.com.br` ou URL de homologação).
2. Adicione em **Redirect URLs**:
   - `https://sua-url.com.br/entrar` (confirmação de e-mail no cadastro)
   - `https://sua-url.com.br/redefinir-senha` (recuperação e redefinição de senha)
   - `https://sua-url.com.br/**` (opcional para ambientes de preview)

Em **Authentication → Multi-Factor / Attack Protection / Rate Limits** no painel do Supabase:
1. Habilite **TOTP (App Authenticator)** para suportar o cadastro/desafio real implementado em `/configuracoes` e `/entrar`.
2. Revise limites de requisição (login, cadastro, recuperação de senha, verificação MFA) compatíveis com o tráfego esperado.
3. Configure **CAPTCHA** (ex.: Cloudflare Turnstile ou hCaptcha) antes da operação pública para mitigar bots e spam (exige site key pública e secret key no painel do Supabase).
4. Configure SMTP próprio com SPF/DKIM/DMARC no DNS para envio confiável de confirmações e alertas.

### Roteiro de validação manual com Supabase real
Após configurar as variáveis e URLs acima:
1. Acesse `/painel`, `/configuracoes`, `/configuracao/segmento` e `/configuracao/estabelecimento` sem estar autenticado — deve redirecionar para `/entrar`.
2. Crie uma conta em `/criar-conta` com confirmação de e-mail ativada — deve direcionar para `/confirmacao` sem expor o e-mail na URL.
3. Confirme o e-mail pelo link recebido e faça login em `/entrar` — deve retornar à rota privada solicitada originalmente.
4. Atualize a página (`F5`) diretamente em `/painel` e `/configuracoes` — a sessão deve permanecer válida.
5. Teste recuperação de senha em `/recuperar-senha`, abra o link recebido em `/redefinir-senha`, confirme que o fragmento/token é removido da URL e salve uma nova senha.
6. Em `/configuracoes`, ative um autenticador TOTP, saia, entre novamente e confirme que o acesso privado é bloqueado até validar o código de 6 dígitos (`aal2`).
7. Teste **Encerrar outras sessões** em dois navegadores distintos.
8. Clique em **Sair da conta** no menu lateral e tente acessar `/painel` novamente — deve bloquear e redirecionar para `/entrar`.


