#!/bin/bash
# Makes the small Mac copy, beside this folder. The offline tools are left out: Mote fetches them once when they are first used. bash tools/mac-copy.sh
cd "$(dirname "$0")/../.." || exit 1; T="$(mktemp)"; O="Mote for Mac (small).tar.gz"
tar --exclude='*.onnx' --exclude='*.command' --exclude=mote/node_modules --exclude=mote/.tools --exclude=mote/studio --exclude=mote/test/out --exclude=mote/bin --exclude=mote/dist --exclude=mote/Mote.app --exclude=mote/.git --owner=0 --group=0 --mode='u=rwX,go=rX' -cf "$T" mote && tar --owner=0 --group=0 --mode=755 -rf "$T" mote/*.command && gzip -9 -c "$T" > "$O" && rm "$T" && ls -la "$O"
