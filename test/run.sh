#!/bin/bash
# Usage: test/run.sh docs pics media words quick   (groups run side by side)
cd "$(dirname "$0")/.."; FX="$(cygpath -m "$TEMP/mote-fx")"
for p in "$@"; do MOTE_TEST=actions MOTE_PART=$p MOTE_FX="$FX" MOTE_OUT="$FX/out-$p" MOTE_SHOTS="$FX/shots" timeout 110 node_modules/electron/dist/electron.exe . > "$FX/log-$p.txt" 2>&1 & done; wait
for p in "$@"; do grep -E "^(FAIL|DONE)" "$FX/log-$p.txt" || { echo "NO RESULT $p"; tail -5 "$FX/log-$p.txt"; }; done
