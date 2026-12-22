#!/bin/sh
# render.sh jobs.json (in the work folder): renders the jobs in two headless browsers side by side
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../.." && pwd); export NODE_PATH="$REPO/node_modules:$(npm root -g)"
[ -f view.js ] || npx --prefix "$REPO" esbuild "$HERE/view.src.js" --bundle --outfile=view.js --log-level=error
python3 - "$1" <<'P'
import json,sys; j=json.load(open(sys.argv[1])); json.dump(j[::2],open('ra_'+sys.argv[1],'w')); json.dump(j[1::2],open('rb_'+sys.argv[1],'w'))
P
(timeout 100 node "$HERE/shot.cjs" "ra_$1" 2 & timeout 100 node "$HERE/shot.cjs" "rb_$1" 2 & wait)
