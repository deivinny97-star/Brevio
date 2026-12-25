# Política de Retenção, Exclusão, Backups e Continuidade — BREVIO

> **Estado real:** este documento define o padrão operacional e técnico da BREVIO. **Nenhum backup automático, PITR ou bucket de Storage está ativo neste ambiente**, pois não há projeto Supabase conectado nem conta de produção contratada.

---

## 1. Política de Retenção e Exclusão de Dados (H4.1)

A BREVIO prioriza **arquivamento lógico** (`is_active = false`, `archived_at`) na camada operacional para preservar integridade histórica, financeira e de auditoria, evitando exclusões em cascata inadequadas.

| Categoria de dado | Tabelas principais | Política operacional atual | Preservação / observação |
| --- | --- | --- | --- |
| Conta e perfil do titular | `auth.users`, `public.profiles` | Mantidos enquanto a conta estiver ativa | Exclusão definitiva exige fluxo server-side futuro e validação jurídica de prazos fiscais/contratuais. |
| Estabelecimentos e vínculos | `public.businesses`, `public.business_members` | Arquivamento lógico / remoção de vínculo com proteção do último `owner` | Não permite exclusão do último proprietário ativo sem transferência de propriedade. |
| Clientes e vínculos (pets/veículos) | `public.customers`, `public.customer_pets`, `public.customer_vehicles` | Arquivamento lógico (`is_active`, `archived_at`) | FKs `ON DELETE RESTRICT` impedem exclusão física quando há histórico operacional. Anonimização LGPD depende de rotina dedicada pós-revisão jurídica. |
| Catálogo | `public.catalog_categories`, `public.services`, `public.products`, `public.product_variants`, `public.product_modifiers` | Desativação lógica (`is_active = false`) | Exclusão física restrita a `owner` no banco e bloqueada quando há referências em vendas, ordens, pedidos ou estoque. |
| Operações e financeiro | `public.appointments`, `public.sales`, `public.work_orders`, `public.food_orders`, `public.transactions` | Imutabilidade após conclusão; cancelamento lógico com motivo | Devem ser preservados por prazo legal/fiscal definido pela contabilidade/assessoria jurídica (ex.: referência usual de 5 anos no Brasil — **validar juridicamente**). |
| Trilha de estoque e auditoria | `public.inventory_movements`, `public.audit_logs` | **Imutáveis via trigger** (`BEFORE UPDATE OR DELETE` bloqueados) | Essenciais para integridade contábil, rastreabilidade e investigação de incidentes. Não gravar senhas, tokens ou PII desnecessária. |
| Preferências de consentimento | `localStorage` (`brevio_cookie_consent_v1`) | Armazenado localmente no navegador | Pode ser revogado/alterado a qualquer momento em `/cookies` ou no rodapé. |

**Pendência jurídica/produto:** definir prazos formais de retenção, processo de anonimização de titulares sem ferir integridade contábil e canal oficial do DPO antes da operação comercial.

---

## 2. Exportação de Dados (H4.2)

- **Dados do próprio usuário (`/configuracoes`):** botão **Exportar meus dados (JSON)** usando `src/services/privacy/dataExportService.ts` para exportar exclusivamente `profiles` do próprio titular e seus vínculos em `business_members` (via RLS, sem tokens, senhas, `document_number` ou dados de terceiros).
- **Dados operacionais do estabelecimento (`/painel/relatorios`):** exportação CSV/impressão restrita a `owner` e `manager`, com sanitização contra CSV Injection e registro automático em `audit_logs` (`log_report_export_audit`). *Limitação conhecida:* atualmente a exportação CSV de relatórios captura apenas a página visível (25 registros).

---

## 3. Política de Backups (H4.3)

**Status atual:** **NÃO configurado / não verificado** (nenhum projeto Supabase de produção vinculado).

Recursos oficiais esperados ao contratar o Supabase (conforme plano vigente à época — **confirmar na página oficial de preços antes de contratar**):

| Item | Plano Free | Plano Pro / superiores (referência) |
| --- | --- | --- |
| Backups diários automáticos | Não garantidos para continuidade comercial | Incluídos (retenção típica de 7 dias; verificar limites do plano) |
| Point-in-Time Recovery (PITR) | Não disponível | Add-on pago conforme retenção desejada |
| Frequência / RPO | Manual (exportação `pg_dump`) | Diário (RPO ≤ 24h) ou contínuo com PITR |
| Responsabilidade | Equipe técnica BREVIO | Infraestrutura: Supabase / Validação e testes de restore: BREVIO |
| Exportação complementar | Script periódico criptografado fora da mesma conta | Recomendada cópia lógica mensal em armazenamento segregado |

---

## 4. Procedimento de Teste de Restauração em Ambiente Isolado (H4.4)

> **Regra absoluta:** **nunca** execute restauração destrutiva diretamente no banco de produção.

1. Criar ou selecionar um projeto Supabase / PostgreSQL **exclusivamente de testes** (totalmente isolado da produção).
2. Restaurar o backup mais recente (via painel Supabase *Restore to new project* ou `pg_restore` / `psql` a partir de dump criptografado).
3. Validar integridade estrutural:
   - Confirmar presença das **31 tabelas** com `rowsecurity = true`.
   - Conferir contagem de registros em tabelas críticas (`businesses`, `business_members`, `customers`, `sales`, `appointments`, `inventory_movements`, `audit_logs`).
4. Executar as **8 suítes SQL** (`supabase/tests/*.sql` — todas em `BEGIN ... ROLLBACK`) para validar RLS, FKs compostas, fila diária e RPCs.
5. Testar autenticação com usuário de teste, troca de estabelecimento e acesso negativo entre tenants.
6. Registrar data, responsável, versão do backup, tempo total de recuperação (RTO medido) e resultado — em seguida, encerrar ou limpar o ambiente temporário.

---

## 5. Segurança de Uploads / Supabase Storage (H4.7)

**Status atual:** **NÃO implementado / não configurado.** Nenhuma referência a `storage.from()` existe no código-fonte.

Quando uploads forem adicionados (ex.: logo do estabelecimento ou foto de produto):
1. Criar buckets **privados** (`public = false`) com acesso por URL assinada de curta duração quando conter qualquer dado de cliente/empresa.
2. Restringir **MIME type**, extensão e **tamanho máximo** (ex.: ≤ 2 MB para imagens, sem aceitar SVG enviado por usuários para evitar XSS).
3. Validar permissões por `business_id` e papel (`owner`/`manager`) usando policies em `storage.objects` (prefixo `{business_id}/...`).
4. Renomear arquivos com UUID no backend, nunca confiar no nome original do navegador.
5. Nunca marcar Storage como ativo apenas por existir código de upload no frontend sem testar policies reais no projeto Supabase.
