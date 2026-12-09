#!/usr/bin/env bash
# Bundles the viewer and stages it with the GLBs: ./build.sh <stage_dir> (needs `npm i three esbuild` in <work_dir>)
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; PACK="$HERE/../SocialHub_Avatar_Pack"; OUT="$1"; WORK="${2:-$OUT/../vw}"
mkdir -p "$OUT/assets"
cp "$HERE/index.html" "$OUT/"; cp "$HERE/viewer.src.js" "$WORK/"
(cd "$WORK" && npx esbuild viewer.src.js --bundle --minify --format=iife --outfile="$OUT/viewer.js")
python3 "$HERE/stage_assets.py" "$PACK" "$OUT/assets"
