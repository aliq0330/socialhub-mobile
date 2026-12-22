#!/bin/sh
# build.sh [id ...] (run in an empty work folder, see README.md): faces from gen/<id>_img.png and gen/<id>_3d.glb. Without ids: only the reference renders.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../../.." && pwd); export NODE_PATH="$REPO/node_modules:$(npm root -g)"
SHOT="$HERE/../../free-clothes/shot.cjs"; mkdir -p ref gen
(cd "$REPO" && npx esbuild "$HERE/view.src.js" --bundle --log-level=error) > view.js
node "$SHOT" "$HERE/jobs_ref.json" 2
for x in "$@"; do
  python3 "$HERE/align.py" "$x"; python3 "$HERE/paint.py" "$x"; python3 "$HERE/patch.py" "$x"
  echo "[{\"out\":\"gen/${x}_front.png\",\"sex\":\"${x%%_*}\",\"facePatch\":\"/w/gen/$x\",\"w\":1024,\"h\":1024,\"bg\":\"#ffffff\",\"cams\":[{\"ortho\":0.34,\"y\":1.755,\"el\":0,\"d\":3,\"az\":0}]}]" > "gen/${x}_front.json"
  for i in 1 2; do node "$SHOT" "gen/${x}_front.json" 1; python3 "$HERE/tone.py" "$x"; done
done
