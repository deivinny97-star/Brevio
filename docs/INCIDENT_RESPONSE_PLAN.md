# Plano de Resposta a Incidentes de Segurança — BREVIO (H4.5)

> **Nota de governança:** este runbook orienta a resposta operacional da equipe técnica. Em caso de incidente envolvendo dados pessoais, deve ser acionada **assessoria jurídica** para avaliar comunicação formal à ANPD e aos titulares conforme a **LGPD (art. 48)** e prazos regulamentares vigentes.

---

## 1. Identificação
Fontes previstas de detecção:
- Alertas externos de monitoramento (quando `registerErrorMonitorTransport()` estiver conectado a ferramenta como Sentry).
- Logs do **Supabase Auth / PostgreSQL / Edge Functions** (ex.: pico de erros 401/403/5xx, tentativas repetidas de login/MFA).
- `public.audit_logs` (alterações anômalas em `owner_id`, remoção de membros, exportações em massa, ajustes críticos de estoque/preço).
- Relatos de clientes via canal oficial de contato (`/contato`).

## 2. Classificação de Severidade
| Nível | Critério | Exemplos | Prazo inicial de resposta |
| --- | --- | --- | --- |
| **P1 — Crítico** | Vazamento entre tenants, exposição de segredo, bypass de autenticação/RLS ou indisponibilidade total | Exposição de `service_role`, falha RLS, invasão de conta `owner` | Imediato |
| **P2 — Alto** | Falha em MFA, corrupção de estoque/financeiro, erro sistêmico em RPC crítica | Duplicidade de cobrança, falha em `create_sale_atomic()` | ≤ 2 horas |
| **P3 — Médio** | Degradação parcial, spam/abuso contido, falha de exportação | Pico de bots no cadastro, lentidão em relatórios | ≤ 1 dia útil |
| **P4 — Baixo** | Erro cosmético ou de baixa abrangência sem risco a dados | Falha pontual de UI sem perda de dados | Próxima janela |

## 3. Contenção
1. **Isolar a superfície afetada** sem destruir evidências (preservar logs e snapshots).
2. Se houver suspeita de comprometimento de segredo (`SUPABASE_SERVICE_ROLE_KEY`, `MERCADOPAGO_*`, SMTP): **rotacionar imediatamente** as chaves no provedor.
3. Se houver comprometimento de conta administrativa: revogar sessões ativas no Supabase Auth, resetar credenciais e exigir MFA (`aal2`).
4. Se houver falha de política RLS ou RPC: revogar `EXECUTE` da função afetada ou aplicar migration corretiva urgente em staging e produção.
5. Em ataques automatizados/abuso: endurecer rate limits e ativar/reforçar CAPTCHA (Turnstile/hCaptcha) na borda/Supabase Auth.

## 4. Investigação
- Determinar janela temporal, contas/estabelecimentos afetados e vetor de exploração.
- Consultar `public.audit_logs` e logs do Supabase **sem exportar segredos, tokens ou senhas**.
- Reproduzir o problema exclusivamente em ambiente isolado de testes.

## 5. Recuperação
- Aplicar correção revisada (PR + testes + validação de padrões + migration aditiva).
- Confirmar integridade de dados e, se necessário, executar procedimento de restauração descrito em `docs/DATA_RETENTION_AND_CONTINUITY.md` (primeiro em ambiente isolado).
- Monitorar estabilidade após restauração.

## 6. Comunicação
- **Interna:** informar responsáveis técnicos e de negócio assim que P1/P2 for confirmado.
- **Clientes afetados:** mensagem clara, objetiva e transparente informando o ocorrido, medidas tomadas e orientações recomendadas (ex.: troca de senha).
- **ANPD / Titulares (LGPD art. 48):** avaliar com assessoria jurídica quando o incidente puder acarretar risco ou dano relevante aos titulares.

## 7. Registro Pós-Incidente
Documentar em registro interno protegido (sem dados sensíveis desnecessários):
- Data/hora de detecção, início estimado e encerramento.
- Severidade, causa raiz e sistemas afetados.
- Ações de contenção e recuperação executadas.
- Melhorias preventivas abertas e atualização correspondente em `REQUIREMENTS_MATRIX.md` e `SECURITY_PRIVACY_STANDARD.md`.
