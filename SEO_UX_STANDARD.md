# SEO_UX_STANDARD.md — Padrão de SEO Técnico, Acessibilidade e UX

Este documento consolida as diretrizes dos **requisitos 1–19** (SEO técnico, privacidade analítica, conversão, acessibilidade e credibilidade) da **BREVIO**, que fazem parte da matriz oficial dos 50 requisitos em `REQUIREMENTS_MATRIX.md` (referências: Google Search Central, Google Analytics Consent Mode e Schema.org).

## 1. SEO e Estrutura Técnica (Requisitos 1–7)

1. **Página 404 personalizada (`/src/app/routes/NotFoundPage.tsx`):** identidade BREVIO, mensagem clara, link de retorno e `meta robots="noindex, nofollow"`. **Nota de infraestrutura:** em SPAs Vite servidas estaticamente, é necessário configurar o servidor/CDN (ex.: Edge/Express) para retornar **HTTP 404 real** em rotas desconhecidas em vez de HTTP 200.
2. **`robots.txt` (`/public/robots.txt`) e `sitemap.xml` (`/public/sitemap.xml`):** liberam apenas as 5 páginas públicas indexáveis (`/`, `/planos`, `/privacidade`, `/cookies`, `/contato`) e bloqueiam rastreamento desnecessário de rotas privadas (`/entrar`, `/criar-conta`, `/recuperar-senha`, `/redefinir-senha`, `/configuracao/`, `/painel`, `/configuracoes`, `/confirmacao`, `/design-system`). **Atenção:** substituir o domínio placeholder `https://SEU-DOMINIO-OFICIAL.com.br` em `public/sitemap.xml` e descomentar `Sitemap:` em `public/robots.txt` antes do envio ao Search Console.
3. **Título único por página:** definido via `PageMeta` em toda rota (30–60 caracteres sempre que possível, sem duplicidades).
4. **Meta description única:** definida via `PageMeta` em toda página pública (120–160 caracteres, descrição fiel sem excesso de palavras-chave).
5. **Links internos:** textos descritivos, sem links quebrados e atualizados quando rotas forem alteradas.
6. **Breadcrumbs:** componente acessível `Breadcrumbs` com `BreadcrumbList` estruturado nas páginas públicas internas (`/planos`, `/privacidade`, `/cookies`, `/contato`).
7. **Alt text nas imagens:** imagens informativas com descrição objetiva; imagens decorativas com `alt=""`. As imagens de interface utilizam **WebP** em `public/images/` com `width`/`height` explícitos, `fetchPriority="high"` apenas na hero e `loading="lazy"` abaixo da dobra.

## 2. Privacidade e Análise (Requisitos 8–9)

8. **Página de Privacidade (`/privacidade`):** explica categorias de dados, finalidades, fornecedores, retenção, direitos do titular e canal de contato (sinalizando o que ainda depende de definição formal).
9. **Google Analytics 4:** módulo `src/services/analytics/ga4.ts` integrado ao `AnalyticsTracker` com Consent Mode v2 (`send_page_view: false` e kill-switch `ga-disable-*`). Carrega e rastreia apenas rotas classificadas como `public_trackable`, apenas se `VITE_GA_MEASUREMENT_ID` válido estiver configurado e após consentimento explícito em `analíticos`. Eventos ativos: `page_view`, `click_signup`, `click_cta` e `view_plans` (`form_submit_success` disponível para futuros formulários públicos).

## 3. Conversão e Experiência (Requisitos 10–14)

10. **CTA acima da dobra:** páginas públicas de aquisição exibem uma ação principal clara e funcional na primeira viewport.
11. **CTA fixo no celular:** exibido somente em páginas públicas de aquisição (`/` e `/planos`) via `MobileStickyCta`, respeitando `safe-area-inset-bottom`, altura compacta (≤ 15% da viewport) e ocultado automaticamente quando o banner de cookies estiver ativo ou em dashboards privados.
12. **Página de obrigado/confirmação (`/confirmacao`):** exibe confirmação somente após estado real da operação (`location.state`), com `noindex, nofollow` e sem dados pessoais na URL.
13. **Prazo de resposta visível (`/contato`):** não inventar prazos nem horários; manter aviso transparente até a definição operacional real do suporte.
14. **Imagem de compartilhamento (Open Graph):** `og:title`, `og:description`, `og:image`, `og:url`, `og:site_name` e Twitter Cards configurados em `index.html` e atualizados dinamicamente por `PageMeta`.

## 4. Confiança e Credibilidade (Requisitos 15–19)

15. **Cinco perguntas frequentes:** a página inicial mantém 6 perguntas frequentes reais e atualizadas sobre a plataforma (`FaqSection`).
16. **Cases com resultado:** omitidos até existirem clientes reais com dados verificáveis e autorização expressa de divulgação.
17. **Avaliações reais:** omitidas até existirem depoimentos legítimos autorizados. Proibido fabricar nomes, fotos, notas ou `AggregateRating`.
18. **Mapa e como chegar:** omitido enquanto não houver sede física confirmada para atendimento presencial.
19. **Schema e dados estruturados (JSON-LD):** `Organization` e `SoftwareApplication` no site público e `BreadcrumbList` em páginas internas públicas — estritamente coerentes com informações reais.

## 5. Identidade Visual e Acessibilidade

- Paleta oficial: `#101114` (fundo), `#191C22` (superfícies), `#292E38` (bordas), `#B5BAC4` (detalhes), `#F4F4F5` (texto principal).
- Tipografia: `Manrope` (display), `DM Sans` (interface), `JetBrains Mono` (dados/código com `tabular-nums`).
- Contraste mínimo WCAG AA, foco visível (`focus-visible`), suporte a `prefers-reduced-motion` e alvos de toque confortáveis no celular.
- Proibido usar categorias internas (`A/B/C/D`), etiquetas de status decorativas ou métricas fictícias.
- **Páginas institucionais ainda pendentes:** `/termos` (Termos de Uso) e página pública de status **não** existem nesta versão e não devem ser linkadas ou inventadas até definição jurídica e operacional. O link público para `/design-system` deve ser reavaliado antes do lançamento comercial.
- **Referência de bundle de produção (`bun run build`, Vite 8.4.6 Rolldown):** chunks iniciais `index` **113,33 kB** (`29,59 kB` gzip), `vendor-supabase` **218,68 kB** (`56,64 kB` gzip) e `vendor-react` **463,77 kB** (`142,48 kB` gzip), totalizando **795,78 kB bruto / 228,71 kB gzip**, com páginas secundárias carregadas via `React.lazy`. Medições Lighthouse/Core Web Vitals em rede real permanecem pendentes.
