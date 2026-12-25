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
   - Cria as 11 entidades com UUIDs, timestamps, RLS inicial, `handle_new_user` e catálogos públicos (`segments` e `plans`).
2. `supabase/migrations/20260102000000_harden_rls_and_integrity.sql`
   - Aplica chave estrangeira composta `(customer_id, business_id)` em `transactions`, imutabilidade de `business_id`, proteção de `owner_id`/`segment_id`/`is_active` contra alterações por `manager`, criação atômica do proprietário em `business_members`, proteção concorrente do último `owner` (`FOR UPDATE`), proteção/sincronização de `profiles.email` com `auth.users.email` e triggers de `audit_logs`.

## Passo 4 — Executar a suíte de testes RLS (ambiente de testes)
Com as duas migrations aplicadas em um projeto Supabase de testes ou PostgreSQL local, execute:

```sql
-- Conteúdo completo de:
supabase/tests/rls_security_tests.sql
```

A suíte executa dentro de `BEGIN ... ROLLBACK` (não deixa dados fictícios no banco) e valida os 10 cenários obrigatórios de isolamento multiestabelecimento, permissões de gerente/staff, último proprietário e sincronização de e-mail.

## Passo 5 — Autenticação e Redirect URLs (Etapa B)
Em **Authentication → URL Configuration** no painel do Supabase:
1. Defina **Site URL** com a URL base da aplicação (ex.: `https://sua-url.com.br` ou URL de homologação).
2. Adicione em **Redirect URLs**:
   - `https://sua-url.com.br/entrar` (confirmação de e-mail no cadastro)
   - `https://sua-url.com.br/redefinir-senha` (recuperação e redefinição de senha)
   - `https://sua-url.com.br/**` (opcional para ambientes de preview)

### Roteiro de validação manual com Supabase real
Após configurar as variáveis e URLs acima:
1. Acesse `/painel`, `/configuracoes`, `/configuracao/segmento` e `/configuracao/estabelecimento` sem estar autenticado — deve redirecionar para `/entrar`.
2. Crie uma conta em `/criar-conta` com confirmação de e-mail ativada — deve direcionar para `/confirmacao` sem expor o e-mail na URL.
3. Confirme o e-mail pelo link recebido e faça login em `/entrar` — deve retornar à rota privada solicitada originalmente.
4. Atualize a página (`F5`) diretamente em `/painel` e `/configuracoes` — a sessão deve permanecer válida.
5. Teste recuperação de senha em `/recuperar-senha`, abra o link recebido em `/redefinir-senha`, confirme que o fragmento/token é removido da URL e salve uma nova senha.
6. Clique em **Sair da conta** no menu lateral e tente acessar `/painel` novamente — deve bloquear e redirecionar para `/entrar`.

