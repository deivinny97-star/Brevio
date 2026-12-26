#!/usr/bin/env bash
set -euo pipefail

# Runner seguro para as 8 suítes pgTAP da BREVIO (BEGIN ... ROLLBACK).
# Requer extensão pgtap habilitada no banco de TESTES (ex.: create extension if not exists pgtap with schema extensions;).
# Valida plano TAP (1..N), ausência de "not ok" e contagem exata de linhas "ok"/"not ok".
# Nunca execute contra o banco de produção.

if [[ -z "${TEST_DATABASE_URL:-}" ]]; then
  echo "ERRO: defina TEST_DATABASE_URL apontando para um banco PostgreSQL/Supabase de TESTES." >&2
  echo "Nenhum teste foi executado." >&2
  exit 2
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "ERRO: utilitário 'psql' não encontrado neste ambiente." >&2
  echo "Nenhum teste foi executado." >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

SUITES=(
  "rls_security_tests.sql"
  "stage_f1_multi_tenant_tests.sql"
  "stage_f2_customers_tests.sql"
  "stage_f3_catalog_inventory_tests.sql"
  "stage_f4_f5_operations_tests.sql"
  "stage_f6_reports_and_audit_tests.sql"
  "stage_h1_integrity_tests.sql"
  "stage_h1_5_to_h1_8_tests.sql"
)

PASSED=0
FAILED=0

for suite in "${SUITES[@]}"; do
  file="${SCRIPT_DIR}/${suite}"
  if [[ ! -f "$file" ]]; then
    echo "FAIL  ${suite} (arquivo ausente)" >&2
    FAILED=$((FAILED + 1))
    continue
  fi

  echo "RUN   ${suite}"
  output=""
  if ! output="$(psql "$TEST_DATABASE_URL" -X -t -A -v ON_ERROR_STOP=1 -f "$file" 2>&1)"; then
    printf '%s\n' "$output" >&2
    echo "FAIL  ${suite} (erro SQL)" >&2
    FAILED=$((FAILED + 1))
    continue
  fi

  printf '%s\n' "$output"

  plan_line="$(printf '%s\n' "$output" | grep -E '^1\.\.[0-9]+$' | head -n1 || true)"
  if [[ -z "$plan_line" ]]; then
    echo "FAIL  ${suite} (No plan found in TAP output)" >&2
    FAILED=$((FAILED + 1))
    continue
  fi

  expected="${plan_line#1..}"
  ok_count="$(printf '%s\n' "$output" | grep -cE '^ok [0-9]+' || true)"
  not_ok_count="$(printf '%s\n' "$output" | grep -cE '^not ok [0-9]+' || true)"
  total_count=$((ok_count + not_ok_count))

  if [[ "$not_ok_count" -gt 0 || "$total_count" -ne "$expected" ]]; then
    echo "FAIL  ${suite} (plan=${expected}, ok=${ok_count}, not_ok=${not_ok_count})" >&2
    FAILED=$((FAILED + 1))
  else
    echo "PASS  ${suite} (${ok_count}/${expected} assertions)"
    PASSED=$((PASSED + 1))
  fi
done

echo ""
echo "Resumo pgTAP/psql: ${PASSED} suítes aprovadas, ${FAILED} falhas (total: ${#SUITES[@]})."

if [[ "$FAILED" -gt 0 ]]; then
  exit 1
fi
