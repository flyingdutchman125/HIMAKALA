#!/usr/bin/env bash
set -euo pipefail

PGDATA="${PGDATA:-/var/lib/postgresql/data}"
PGBIN="/usr/lib/postgresql/16/bin"

mkdir -p "$PGDATA" /var/run/postgresql
chown -R postgres:postgres "$PGDATA" /var/run/postgresql
chmod 700 "$PGDATA"

if [ ! -s "$PGDATA/PG_VERSION" ]; then
  echo "[himakala] Initializing PostgreSQL cluster in $PGDATA..."
  su - postgres -c "$PGBIN/initdb -D '$PGDATA' --encoding=UTF8 --locale=C.UTF-8"

  echo "[himakala] Starting temporary PostgreSQL for schema & seed setup..."
  su - postgres -c "$PGBIN/pg_ctl -D '$PGDATA' -o \"-c listen_addresses='127.0.0.1'\" -w start"

  echo "[himakala] Applying pre-init compatibility shim..."
  su - postgres -c "psql -v ON_ERROR_STOP=1 -d postgres -f /opt/himakala/docker/pre-init.sql"

  echo "[himakala] Applying FULL_SETUP_HIMAKALA.sql..."
  su - postgres -c "psql -v ON_ERROR_STOP=1 -d postgres -f /opt/himakala/backend/database/FULL_SETUP_HIMAKALA.sql"

  echo "[himakala] Applying PostgREST role grants..."
  su - postgres -c "psql -v ON_ERROR_STOP=1 -d postgres -f /opt/himakala/docker/post-init.sql"

  echo "[himakala] Stopping temporary PostgreSQL..."
  su - postgres -c "$PGBIN/pg_ctl -D '$PGDATA' -m fast -w stop"
fi

echo "[himakala] Starting PostgreSQL..."
su - postgres -c "$PGBIN/pg_ctl -D '$PGDATA' -o \"-c listen_addresses='127.0.0.1'\" -w start"

export PGRST_DB_URI="postgres://authenticator:authenticator_secret@127.0.0.1:5432/postgres"
export PGRST_DB_SCHEMAS="public"
export PGRST_DB_ANON_ROLE="anon"
export PGRST_JWT_SECRET="${PGRST_JWT_SECRET:-himakala-docker-jwt-secret-key-2026-32chars}"
export PGRST_SERVER_PORT="3000"
export PGRST_SERVER_HOST="127.0.0.1"

echo "[himakala] Starting PostgREST on 127.0.0.1:3000..."
postgrest &
PGRST_PID=$!

cleanup() {
  echo "[himakala] Shutting down services..."
  nginx -s quit || true
  kill -TERM "$PGRST_PID" 2>/dev/null || true
  su - postgres -c "$PGBIN/pg_ctl -D '$PGDATA' -m fast -w stop" || true
  exit 0
}
trap cleanup SIGTERM SIGINT

echo "[himakala] Starting Nginx on port 80..."
nginx -g "daemon off;" &
NGINX_PID=$!

wait -n "$PGRST_PID" "$NGINX_PID"
cleanup
