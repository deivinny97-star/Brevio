# PROJECT_RULES.md — Governança Permanente da BREVIO

Este é o documento central de padrões da plataforma **BREVIO** (SaaS de gestão empresarial multissegmento). Ele permanece válido durante toda a vida do projeto e deve ser consultado **antes** de qualquer alteração de código, conteúdo, banco de dados, navegação, design ou integração.

## 1. Documentos obrigatórios do projeto

| Documento | Escopo |
| --- | --- |
| `PROJECT_RULES.md` | Regras centrais, fluxo de trabalho obrigatório e matriz de auditoria. |
| `SECURITY_PRIVACY_STANDARD.md` | Segurança técnica, RLS, autenticação, cookies, consentimento e LGPD. |
| `SEO_UX_STANDARD.md` | Diretrizes permanentes dos requisitos 1–19 (SEO técnico, acessibilidade, conversão e credibilidade). |
| `REQUIREMENTS_MATRIX.md` | **Matriz oficial dos 50 requisitos** permanentes com status real, evidências, pendências e roadmap. |
| `CHANGE_CHECKLIST.md` | Checklist pré e pós-alteração executado a cada tarefa. |
| `docs/DATA_RETENTION_AND_CONTINUITY.md` | Política de retenção/exclusão, exportação pessoal, backups, restore isolado e uploads futuros (H4). |
| `docs/INCIDENT_RESPONSE_PLAN.md` | Plano de resposta a incidentes P1–P4 e comunicação LGPD art. 48 (H4.5). |
| `docs/MERCADO_PAGO_ARCHITECTURE.md` | Arquitetura preparada (inativa) para futura integração de pagamentos Mercado Pago. |

## 2. Separação entre áreas

- **Site público (indexável):** página inicial (`/`), planos (`/planos`), privacidade (`/privacidade`), cookies (`/cookies`), contato (`/contato`) e futuras páginas públicas de funcionalidades/segmentos.
- **Aplicação privada (`noindex, nofollow`):** autenticação (`/entrar`, `/criar-conta`, `/recuperar-senha`, `/redefinir-senha`), configuração (`/configuracao/segmento`, `/configuracao/estabelecimento`, protegidas por `ProtectedRoute`), confirmação (`/confirmacao`), painel (`/painel`, `/painel/estabelecimentos`, `/painel/clientes`, `/painel/clientes/:customerId`, `/painel/servicos`, `/painel/produtos`, `/painel/categorias`, `/painel/estoque`, `/painel/agenda`, `/painel/vendas`, `/painel/ordens`, `/painel/pedidos`, `/painel/relatorios`, `/painel/atividades`, `/painel/equipe`, protegidos), configurações (`/configuracoes`, protegido) e catálogo interno (`/design-system`).

> **Regra crítica:** `robots.txt` e `noindex` organizam a indexação, e `ProtectedRoute` protege a navegação no frontend, mas **nunca** substituem autenticação real no servidor ou Row Level Security (RLS).

## 3. Processo obrigatório para toda nova tarefa

1. **Análise:** consultar os 4 documentos permanentes e identificar quais regras são afetadas.
2. **Planejamento:** descrever as mudanças necessárias para preservar os padrões.
3. **Implementação:** desenvolver respeitando arquitetura modular, segurança e experiência do usuário.
4. **Verificação:** executar `npm test`, `npm run verify:standards`, `npm run lint` e `npm run build` (mais testes específicos quando houver).
5. **Correção:** resolver falhas antes de concluir a tarefa.
6. **Documentação:** atualizar estes arquivos sempre que surgirem novas rotas, fornecedores, cookies, tabelas ou regras.
7. **Relatório:** informar com clareza o que foi validado, o que depende de credenciais externas e o que requer revisão humana ou jurídica.

> **Estabilidade e carregamento (Etapa C):** a aplicação utiliza `ErrorBoundary` global e por rota (`src/app/ErrorBoundary.tsx`), carregamento sob demanda (`React.lazy` + `Suspense`) para páginas secundárias preservando `ProtectedRoute`, separação de vendors (`vendor-react` e `vendor-supabase`) no `vite.config.ts` com `import.meta.dirname` e imagens WebP otimizadas em `public/images/` (com `og-brevio.jpg` 1200×630 para compartilhamento social).

> **Núcleo multi-tenant (F1), clientes (F2), catálogo/estoque (F3), dashboards (F4), operação dos 12 segmentos (F5), relatórios/auditoria (F6) e estabilização (H1–H8):** o gerenciamento de estabelecimentos e equipe está em `ActiveBusinessProvider`, `businessesService.ts` e `businessMembersService.ts` (com verificação de registro único afetado na H1.4). Clientes utilizam `customersService.ts` e `search_business_customers`. Serviços, produtos, categorias e estoque utilizam `catalogCategoriesService.ts`, `servicesService.ts`, `productsService.ts`, `inventoryService.ts`, FKs compostas por `business_id`, histórico imutável (`inventory_movements`) e atualização atômica via RPC (`create_product_variant_with_initial_stock` na H1.1 em `20260108000000`). Os dashboards F4 consultam exclusivamente a RPC `get_business_dashboard_summary` (zero dados simulados). Os módulos operacionais F5 atendem aos 12 segmentos via `AppointmentsPage`, `SalesPage`, `WorkOrdersPage` e `FoodOrdersPage`, com navegação unificada por papel (`src/app/navigation/segmentNavigation.ts`, H2), `btree_gist`, FKs compostas cliente-pet/veículo (H1.6), validação completa de serviços (H1.5), disponibilidade *fail closed* (H1.7) e contador atômico de fila diária em `appointment_queue_counters` (H1.8 em `20260109000000`), além da correção de sincronização confiável `auth.users.email` → `public.profiles.email` (`20260110000000`), totalizando **10 migrations**, **31 tabelas tipadas** e **8 suítes SQL em formato pgTAP (131 assertions planejadas)**. A segurança (H3) inclui MFA TOTP real (`mfaService.ts`), sincronização entre abas, `signOutOtherSessions` e cabeçalhos HTTP (`public/_headers`, `vercel.json`). A privacidade e continuidade (H4) incluem exportação pessoal parcial em `/configuracoes` (`dataExportService.ts`), documentação de retenção/backups/restore/uploads (`docs/DATA_RETENTION_AND_CONTINUITY.md`), plano de incidentes (`docs/INCIDENT_RESPONSE_PLAN.md`) e preparação inativa do Mercado Pago (`src/services/billing/mercadoPagoContracts.ts`, `docs/MERCADO_PAGO_ARCHITECTURE.md`). A validação definitiva contra PostgreSQL/Supabase real permanece pendente até a execução real das migrations e suítes SQL.

## 4. Regras de integridade (zero dados inventados)

- Não inventar credenciais, chaves de API, domínio definitivo, ID do Google Analytics, endereço físico, CNPJ, telefone, prazo de suporte, estudos de caso ou depoimentos.
- Não simular integrações não configuradas (ex.: autenticação Supabase, cobrança Mercado Pago, envio de e-mails).
- Não exibir categorias internas (`A/B/C/D`) ao cliente final.
- Não declarar conformidade jurídica completa ou certificação legal apenas pela existência do código.

## 5. Subconjunto SEO, UX e Conversão (Requisitos 1–19)

> A matriz completa e oficial dos **50 requisitos** (incluindo segurança, infraestrutura e privacidade) reside em `REQUIREMENTS_MATRIX.md`.

| # | Requisito | Status atual | Observação |
| --- | --- | --- | --- |
| 1 | Página 404 personalizada | Implementado parcialmente | UI BREVIO e `noindex` implementados; status HTTP 404 real depende de configuração do servidor/hospedagem em produção. |
| 2 | `robots.txt` | Implementado e validado | Criado em `public/robots.txt` liberando áreas públicas e restringindo rotas privadas e `/redefinir-senha`. |
| 3 | Título único por página | Implementado e validado | Gerenciado via componente `PageMeta` em todas as 30 rotas. |
| 4 | Meta description única | Implementado e validado | Gerenciado via `PageMeta` em todas as 30 rotas públicas e privadas. |
| 5 | Links internos | Implementado e validado | Centralizados em `APP_ROUTES`, verificados por TypeScript e build. |
| 6 | Breadcrumbs | Implementado e validado | Componente acessível `Breadcrumbs` com `BreadcrumbList` JSON-LD estável (`useMemo`) nas páginas internas públicas. |
| 7 | Alt text nas imagens | Implementado e validado | Validado automaticamente em 134 arquivos de `src/`. |
| 8 | Página de Privacidade | Implementado, aguardando validação | Rota `/privacidade` pronta; revisão jurídica, retenção e canal oficial do DPO pendentes antes do lançamento. |
| 9 | Google Analytics 4 | Implementado, aguardando validação | SPA `page_view` via `AnalyticsTracker`, Consent Mode v2, bloqueio *deny-by-default* de rotas privadas (`ga-disable-*`) e allowlist anti-PII implementados; exige `VITE_GA_MEASUREMENT_ID` real para validação externa. |
| 10 | CTA acima da dobra | Implementado e validado | Ação principal visível na primeira dobra da Home e em Planos. |
| 11 | CTA fixo no celular | Implementado e validado | Componente `MobileStickyCta` discreto apenas em páginas públicas de aquisição e oculto enquanto o banner/modal de cookies estiver aberto. |
| 12 | Página de obrigado/confirmação | Implementado e validado | Rota `/confirmacao` (`noindex`) sem dados pessoais em URLs e condicionada a estado real da operação (`state.verified`). |
| 13 | Prazo de resposta visível | Implementado parcialmente | Página `/contato` exibe claramente que horários e prazos reais devem ser definidos antes da operação comercial. |
| 14 | Imagem de compartilhamento (OG) | Implementado, aguardando validação | `public/images/og-brevio.jpg` (1200×630) configurado; URL absoluta e preview social dependem de `VITE_SITE_URL`/domínio oficial. |
| 15 | 5 perguntas frequentes | Implementado e validado | Seção de FAQ com 6 perguntas reais na página inicial. |
| 16 | Cases com resultado | Condicional | Não publicado até existirem clientes reais com autorização formal. |
| 17 | Avaliações reais | Condicional | Não publicado até existirem depoimentos legítimos autorizados. |
| 18 | Mapa e como chegar | Não aplicável | Sem endereço físico confirmado; nenhum endereço ou mapa artificial foi criado. |
| 19 | Schema / Dados estruturados | Implementado e validado | `Organization`, `SoftwareApplication` e `BreadcrumbList` validados sem dados fictícios. |
