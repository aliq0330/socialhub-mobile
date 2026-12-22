#!/bin/sh
# Runs local_referee.mjs for every referee game at the same time, each in its own copy of one prepared database (LOCAL Postgres on /tmp:5544).
# Usage: sh supabase/verification/local_referee.sh [game ...]
cd "$(dirname "$0")/../.." || exit 1
PG="-h /tmp -p 5544 -U postgres"
export NODE_NO_WARNINGS=1
OUT=$(mktemp -d)
dropdb $PG --if-exists ref_template 2>/dev/null
createdb $PG -T template0 -E UTF8 --locale=C.UTF-8 ref_template || exit 1
node supabase/verification/local_referee.mjs ref_template none >"$OUT/prepare" || { cat "$OUT/prepare"; exit 1; }
PARTS=${*:-"$(node -e "import('./src/features/games/games/referees.ts').then((m) => console.log(m.REFEREE_GAMES.map((g) => g.id).join(' ')))") platform"}
JOBS=""
for p in $PARTS; do
  dropdb $PG --if-exists "ref_$p" 2>/dev/null
  createdb $PG -T ref_template "ref_$p" || exit 1
  (node supabase/verification/local_referee.mjs "ref_$p" "$p" >"$OUT/$p" 2>&1; echo $? >"$OUT/$p.code"; dropdb $PG "ref_$p") &
  JOBS="$JOBS $!"
done
wait $JOBS
CODE=0
for p in $PARTS; do
  grep -E "FAIL|Error" "$OUT/$p"
  echo "$p: $(tail -n 1 "$OUT/$p")"
  [ "$(cat "$OUT/$p.code")" = 0 ] || CODE=1
done
dropdb $PG ref_template
exit $CODE
