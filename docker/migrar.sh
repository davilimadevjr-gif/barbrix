#!/bin/sh
# Aplica, em ordem e uma vez só, cada migration. Cada arquivo é tudo ou nada.
set -eu
dir=${MIGRATIONS:-/migrations}
q() { psql -v ON_ERROR_STOP=1 -qAt "$@"; }
q -c "SET client_min_messages = warning;
  CREATE SCHEMA IF NOT EXISTS migracoes;
  CREATE TABLE IF NOT EXISTS migracoes.aplicadas (nome text PRIMARY KEY, em timestamptz NOT NULL DEFAULT now())"
for f in "$dir"/supabase/*.sql "$dir"/drizzle/*.sql; do
  nome=${f#"$dir"/}
  [ -z "$(q -c "SELECT 1 FROM migracoes.aplicadas WHERE nome = '$nome'")" ] || continue
  echo "aplicando $nome"
  { echo "SET client_min_messages = warning;"; cat "$f"; printf "\n;INSERT INTO migracoes.aplicadas (nome) VALUES ('%s');\n" "$nome"; } | q -1 >/dev/null
done
q -c "INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
    ('midia', 'midia', false, 8388608, '{image/jpeg,image/png,image/webp,image/gif,image/avif}'),
    ('clientes-fotos', 'clientes-fotos', false, 5242880, '{image/jpeg,image/png,image/webp}')
  ON CONFLICT (id) DO NOTHING;
  NOTIFY pgrst, 'reload schema'"
echo "banco em dia"
