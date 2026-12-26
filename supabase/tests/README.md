# Suítes de Testes SQL (pgTAP) — BREVIO

Todas as **8 suítes** em `supabase/tests/*.sql` foram estruturadas em formato **pgTAP** válido:

- `BEGIN;` ... `SET LOCAL search_path = extensions, public, pg_temp;` ... `SELECT plan(N);` ... função temporária `pg_temp.run_*()` ... `SELECT * FROM finish();` ... `ROLLBACK;`
- Todas as chamadas pgTAP (`ok(...)`, `finish()`) executam **após `RESET ROLE`**, evitando o erro `permission denied for table __tresults__` quando o corpo do teste opera sob `ROLE authenticated`.
- `SET LOCAL search_path = extensions, public, pg_temp;` garante resolução de `extensions.pgtap` em projetos Supabase remotos sem alterar a sessão após o `ROLLBACK` e mantendo `pg_temp` por último.
- Isolamento reforçado: todos os usuários sintéticos usam `gen_random_uuid()` (zero UUIDs fixos ou `ON CONFLICT (id) DO NOTHING`), e todos os testes de bloqueio validam SQLSTATE específico (zero `EXCEPTION WHEN OTHERS`).
- Nota sobre `supabase/config.toml`: não existe no repositório e não foi criado artificialmente para evitar conflito com `project_id`/portas/configurações reais do projeto vinculado.
- Total planejado nas 8 suítes: **131 assertions** (21 + 13 + 15 + 21 + 18 + 9 + 13 + 21).

| Arquivo | Plano TAP (`plan(N)`) | Cobertura |
| --- | --- | --- |
| `rls_security_tests.sql` | **21** | Multi-tenancy, FKs, último owner, `manager`/`staff`, proteção e trigger de `profiles.email` (9a–9g) |
| `stage_f1_multi_tenant_tests.sql` | **13** | RPC `create_business_with_owner`, `get_business_members`, papéis e último owner |
| `stage_f2_customers_tests.sql` | **15** | Busca parametrizada, escape `%`, arquivamento lógico e auditoria sem PII |
| `stage_f3_catalog_inventory_tests.sql` | **21** | Catálogo, FK composta, estoque atômico, idempotência e imutabilidade |
| `stage_f4_f5_operations_tests.sql` | **18** | `btree_gist`, vendas, OS, pedidos/mesas, dashboard e menor privilégio |
| `stage_f6_reports_and_audit_tests.sql` | **9** | Relatórios, alertas, auditoria de variações e imutabilidade de `audit_logs` |
| `stage_h1_integrity_tests.sql` | **13** | Variação+estoque atômico, rollback, idempotência e `business_members` |
| `stage_h1_5_to_h1_8_tests.sql` | **21** | Serviços completos, FKs cliente-pet/veículo, disponibilidade fail-closed e fila diária |

## Pré-requisito

No banco de **TESTES** (nunca produção):

- `supabase test db` (CLI local) já traz `pgtap` habilitado.
- Em projeto remoto de testes, habilite uma vez:
  ```sql
  create extension if not exists pgtap with schema extensions;
  ```

## Como executar

Via Supabase CLI (local):
```bash
supabase test db
```

Via `psql` (remoto de **TESTES**):
```bash
export TEST_DATABASE_URL="postgresql://postgres:SENHA@HOST_DE_TESTES:5432/postgres"
bash supabase/tests/run_psql_tests.sh
```

## Como confirmar quais migrations estão aplicadas no Supabase remoto

```sql
select version, name
from supabase_migrations.schema_migrations
order by version;
```

Compare com os **10 arquivos** em `supabase/migrations/` (`20260101` a `20260110`).

## Testes que exigem sessões independentes ou ambiente real (não cobertos por `BEGIN...ROLLBACK`)

1. **Concorrência real da fila diária (`appointment_queue_counters` / H1.8)** — duas conexões paralelas chamando `create_appointment_atomic` no mesmo dia.
2. **Concorrência real de conflito de agenda (`btree_gist`)** — duas conexões paralelas reservando o mesmo profissional e faixa de horário.
3. **Concorrência real do último `owner` (`FOR UPDATE`)** — duas conexões tentando remover/rebaixar dois `owner` simultaneamente.
4. **Fluxo ponta a ponta real do Supabase Auth (GoTrue)** — `supabase.auth.updateUser({ email })` + confirmação por link → conferir atualização conjunta em `auth.users.email` e `public.profiles.email`.
