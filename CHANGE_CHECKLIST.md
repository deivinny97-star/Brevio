# CHANGE_CHECKLIST.md — Checklist Obrigatório de Alterações

Execute este checklist **antes e depois** de qualquer alteração na plataforma **BREVIO**.

## Antes de implementar

- [ ] Li `PROJECT_RULES.md`, `SECURITY_PRIVACY_STANDARD.md`, `SEO_UX_STANDARD.md` e `REQUIREMENTS_MATRIX.md`.
- [ ] Identifiquei se a alteração afeta área pública, área privada ou ambas.
- [ ] Verifiquei se a alteração exige novas tabelas, policies RLS, cookies ou fornecedores externos.
- [ ] Confirmei que nenhum dado fictício, credencial falsa ou avaliação inventada será adicionado.

## Segurança e Privacidade (após implementar)

- [ ] Nenhuma chave privada (`service_role`, tokens, senhas) aparece no código do cliente ou em `VITE_*`.
- [ ] Novas tabelas privadas possuem `business_id`, timestamps e RLS habilitado.
- [ ] Permissões e validações críticas não dependem apenas do frontend.
- [ ] Nenhum dado pessoal sensível (e-mail, senha, token, telefone) é enviado em URLs, logs ou eventos analíticos.
- [ ] Novos rastreadores ou cookies respeitam o sistema de consentimento e foram adicionados à página `/cookies` e `/privacidade`.

## SEO, Navegação e UX (após implementar)

- [ ] Toda nova rota pública possui `<PageMeta>` com título e meta description únicos.
- [ ] Toda nova rota privada ou de confirmação possui `noindex` em `<PageMeta>` e entrada correspondente em `public/robots.txt`.
- [ ] Imagens informativas possuem `alt` descritivo (e decorativas `alt=""`), formato WebP otimizado, dimensões explícitas e sem duplicação no build.
- [ ] Links internos estão íntegros e sem rotas quebradas.
- [ ] Breadcrumbs foram aplicados quando a hierarquia justificar.
- [ ] Dados estruturados (JSON-LD) refletem somente fatos reais e mantêm referência estável (`useMemo` ou constante).
- [ ] Páginas públicas de aquisição têm CTA visível acima da dobra e respeitam o limite de elementos fixos no celular.
- [ ] Contraste, foco por teclado e responsividade móvel foram verificados.

## Validação Técnica e Documentação

- [ ] `npm test` passou sem erros (especificando claramente o que foi simulado).
- [ ] `npm run verify:standards` passou sem erros.
- [ ] `npm run lint` (`tsc --noEmit`) passou sem erros.
- [ ] `npm run build` concluiu com sucesso sem avisos inesperados.
- [ ] `bun audit` executado quando houver alteração de dependências.
- [ ] `REQUIREMENTS_MATRIX.md` e demais documentos permanentes atualizados quando o status de requisitos, rotas, regras, cookies, dependências ou fornecedores mudar.
- [ ] Relatório final lista explicitamente: o que foi validado, o que depende de configuração externa e o que exige revisão humana/jurídica.

## Itens manuais permanentes (não automatizáveis no cliente)

- [ ] Confirmar **HTTP 404 real** no servidor/CDN de produção para rotas inexistentes.
- [ ] Validar GA4 real (`VITE_GA_MEASUREMENT_ID` + DebugView) garantindo consentimento prévio, zero duplicação e bloqueio total em `/painel`, `/painel/*`, `/configuracoes` e `/configuracao/*`.
- [ ] Validar login, cadastro com confirmação de e-mail, MFA TOTP (`aal1` → `aal2`), revogação de outras sessões, persistência de sessão, recuperação/redefinição de senha (`/redefinir-senha`) e logout contra um projeto Supabase real.
- [ ] Aplicar as 9 migrations (`phase1_foundation`, `harden_rls_and_integrity`, `stage_f1_businesses_core`, `stage_f2_customers_module`, `stage_f3_catalog_and_inventory`, `stage_f4_f5_operations_and_dashboards`, `stage_f6_reports_and_audit`, `stage_h1_integrity_and_atomic_variants`, `stage_h1_5_to_h1_8_appointments_integrity`) e executar as 8 suítes SQL (`rls_security_tests.sql`, `stage_f1_multi_tenant_tests.sql`, `stage_f2_customers_tests.sql`, `stage_f3_catalog_inventory_tests.sql`, `stage_f4_f5_operations_tests.sql`, `stage_f6_reports_and_audit_tests.sql`, `stage_h1_integrity_tests.sql`, `stage_h1_5_to_h1_8_tests.sql`) em um projeto Supabase de testes real (incluindo duas conexões concorrentes para fila diária e conflitos de agenda).
- [ ] Confirmar entrega dos cabeçalhos HTTP de segurança (`public/_headers` / `vercel.json`) em staging/produção.
- [ ] Substituir `https://SEU-DOMINIO-OFICIAL.com.br` em `public/sitemap.xml`, descomentar `Sitemap:` em `public/robots.txt` e validar URLs canônicas e `og:image` absoluto após definir o domínio oficial.
- [ ] Revisar `docs/DATA_RETENTION_AND_CONTINUITY.md` (backups, PITR, restauração isolada) e `docs/INCIDENT_RESPONSE_PLAN.md` com equipe e assessoria jurídica antes do lançamento.
- [ ] Validar exportação pessoal JSON em `/configuracoes` contra Supabase real (garantindo que nunca vaza dados de outros usuários/estabelecimentos).
- [ ] Antes de ativar Mercado Pago (Fase 6): validar assinatura HMAC `x-signature`, consulta à API oficial, idempotência e testes em sandbox conforme `docs/MERCADO_PAGO_ARCHITECTURE.md`.
- [ ] Revisar textos legais de `/privacidade`, `/cookies` e criar `/termos` com assessoria jurídica antes da operação comercial.
