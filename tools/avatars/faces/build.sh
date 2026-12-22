#!/bin/sh
# build.sh (run in an empty work folder; it needs gen/<sex>_img.png and gen/<sex>_3d.glb, see README.md): makes gen/<sex>_patch.* and gen/<sex>_newface.jpg
set -e
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../../.." && pwd); export NODE_PATH="$REPO/node_modules:$(npm root -g)"
SHOT="$HERE/../../free-clothes/shot.cjs"; mkdir -p ref gen
(cd "$REPO" && npx esbuild "$HERE/view.src.js" --bundle --log-level=error) > view.js
node "$SHOT" "$HERE/jobs_ref.json" 2
[ -f gen/male_img.png ] && [ -f gen/female_img.png ] || { echo "next: img.py then m3d.py (they spend credits), then run this again"; exit 0; }
python3 "$HERE/align.py"
python3 "$HERE/patch.py" male & python3 "$HERE/patch.py" female & wait
for i in 1 2; do node "$SHOT" "$HERE/jobs_front.json" 2; python3 "$HERE/tone.py" male; python3 "$HERE/tone.py" female; done
