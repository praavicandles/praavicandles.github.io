#!/usr/bin/env bash
# LOCAL ONLY. Build a local copy (Manashops repo script), apply, test, roll back, apply again.
set -euo pipefail
export PGHOST=${PGHOST:-/tmp/pg} PGPORT=${PGPORT:-5544} PGUSER=${PGUSER:-postgres}
D=shops_test; H=$(cd "$(dirname "$0")/.." && pwd); M=${MANASHOPS:-/home/claude/manashops}
(cd "$M" && bash supabase/shops/tests/build_local_copy.sh $D >/dev/null)
psql -d $D -q -v ON_ERROR_STOP=1 -f "$H/tests/local_stubs.sql"
noext() { grep -v 'create extension if not exists pg_net' "$1"; }
echo "== apply";    noext "$H/01_apply.sql" | psql -d $D -q -v ON_ERROR_STOP=1 | tail -2
echo "== test";     psql -d $D -q -At -f "$H/tests/test.sql" | tail -1
echo "== rollback"; psql -d $D -q -v ON_ERROR_STOP=1 -At -f "$H/01_rollback.sql" | tail -1
echo "== apply again"; noext "$H/01_apply.sql" | psql -d $D -q -v ON_ERROR_STOP=1 >/dev/null && echo ok
