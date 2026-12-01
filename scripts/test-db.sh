#!/usr/bin/env bash
# -----------------------------------------------------------------------------
# Valida as migrations em um cluster PostgreSQL temporário e executa a suíte
# de testes de segurança/integridade (tests/database/*.sql).
#
# Requisitos: binários do PostgreSQL (initdb, pg_ctl, psql) no PATH ou em
# PG_BIN. Não requer Docker nem um projeto Supabase.
# Uso: npm run test:db
# -----------------------------------------------------------------------------
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)}"
export PATH="${PG_BIN:+$PG_BIN:}$PATH"

for bin in initdb pg_ctl psql; do
  command -v "$bin" >/dev/null || { echo "Erro: '$bin' não encontrado. Defina PG_BIN." >&2; exit 1; }
done

WORK_DIR="$(mktemp -d)"
PORT="${PG_TEST_PORT:-54399}"
SOCKET_DIR="$WORK_DIR/socket"
mkdir -p "$SOCKET_DIR"

RUN_AS=()
if [[ "$(id -u)" == "0" ]]; then
  # PostgreSQL não roda como root.
  id postgres >/dev/null 2>&1 || { echo "Erro: usuário 'postgres' inexistente." >&2; exit 1; }
  chown -R postgres "$WORK_DIR"
  RUN_AS=(runuser -u postgres --)
fi

cleanup() {
  "${RUN_AS[@]}" pg_ctl -D "$WORK_DIR/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

"${RUN_AS[@]}" initdb -D "$WORK_DIR/data" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${RUN_AS[@]}" pg_ctl -D "$WORK_DIR/data" -l "$WORK_DIR/pg.log" \
  -o "-p $PORT -k $SOCKET_DIR -c listen_addresses=''" -w start >/dev/null

PSQL=("${RUN_AS[@]}" psql -X -q -v ON_ERROR_STOP=1 -h "$SOCKET_DIR" -p "$PORT" -U postgres -d postgres)

echo "▸ Stub do Supabase"
"${PSQL[@]}" -f "$ROOT_DIR/tests/database/00_supabase_stub.sql"

for migration in "$ROOT_DIR"/supabase/migrations/*.sql; do
  echo "▸ Migration $(basename "$migration")"
  "${PSQL[@]}" -f "$migration"
done

echo "▸ Seed"
"${PSQL[@]}" -f "$ROOT_DIR/supabase/seed.sql"

for test_file in "$ROOT_DIR"/tests/database/[1-9]*.sql; do
  echo "▸ Testes $(basename "$test_file")"
  "${PSQL[@]}" -o /dev/null -f "$test_file" 2>&1 | sed -E "s/^psql:[^ ]+ NOTICE:  /  /"
done

echo "✔ Banco de dados: todas as migrations e testes passaram."
