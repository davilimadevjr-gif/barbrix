-- Roda uma vez, quando o banco é criado: senha dos usuários internos.
\set senha `echo "$POSTGRES_PASSWORD"`
ALTER USER authenticator WITH PASSWORD :'senha';
ALTER USER supabase_auth_admin WITH PASSWORD :'senha';
ALTER USER supabase_storage_admin WITH PASSWORD :'senha';
