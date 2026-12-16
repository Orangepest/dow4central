#!/bin/bash
set -euo pipefail
APP="$(cd "$(dirname "$0")/.." && pwd)"
MU="$HOME/projects/dow4-matchups"
ACF="$HOME/.steam/steam/steamapps/appmanifest_2272360.acf"
STATE="$APP/data/last_buildid"
export PATH="$HOME/.nvm/versions/node/v22.18.0/bin:$PATH"
build=$(sed -n 's/.*"buildid"[[:space:]]*"\([0-9]*\)".*/\1/p' "$ACF")
flags=$(sed -n 's/.*"StateFlags"[[:space:]]*"\([0-9]*\)".*/\1/p' "$ACF")
[ -n "$build" ] || { echo "no buildid"; exit 1; }
[ "$flags" = "4" ] || { echo "game not fully installed (StateFlags $flags), waiting"; exit 0; }
[ -f "$STATE" ] && [ "$(cat "$STATE")" = "$build" ] && { echo "steam build $build already done"; exit 0; }
echo "new steam build $build: extracting"
"$MU/refresh.sh"
nice -n 10 "$MU/.venv/bin/python" -I "$MU/tools/site_units.py" "$APP/src/unitpages.json" "$APP/data/snapshots"
tag=$(python3 -I -c "import json;print(str(json.load(open('$APP/src/unitpages.json'))['build']).split('.')[0])")
python3 -I - "$APP/data/patch_meta.json" "$tag" <<'PY'
import json, os, sys, datetime
p, tag = sys.argv[1], sys.argv[2]
m = json.load(open(p)) if os.path.exists(p) else {}
m.setdefault(tag, {}).setdefault('date', datetime.date.today().isoformat())
json.dump(m, open(p, 'w'), indent=1)
PY
python3 -I "$APP/tools/patchnotes.py"
cd "$APP"
npm test >/dev/null
npx wrangler deploy 2>&1 | grep -i "version id"
if [ "$(git branch --show-current)" = main ]; then
git add src/unitpages.json src/patchnotes.json data
git commit -qm "Game data for build $tag (steam build $build)" || true
git push -q origin main || true
fi
echo "$build" > "$STATE"
echo "published patch page for build $tag"
