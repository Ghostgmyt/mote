#!/bin/bash
# Opens Mote on a Mac. The first time, it fetches the free Mac parts it needs (about 350 MB) into this folder only. Nothing is installed in the system.
cd "$(dirname "$0")" || exit 1
say() { printf '\n%s\n' "$1"; }
stop() { say "$1"; exit 1; }
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  if [ ! -x .tools/mac/bin/node ]; then
    case "$(uname -m)" in arm64) A=arm64 ;; *) A=x64 ;; esac
    V=v26.15.1; F="node-$V-darwin-$A.tar.gz"; T="$(mktemp -d)"
    say "Fetching Node.js, which Mote runs on…"
    curl -fL# "https://nodejs.org/dist/$V/$F" -o "$T/$F" && curl -fsL "https://nodejs.org/dist/$V/SHASUMS256.txt" -o "$T/sums" || stop "The download did not work. Check your internet and open this again."
    (cd "$T" && grep " $F\$" sums | shasum -a 256 -c - >/dev/null) || stop "The download was damaged. Open this again."
    mkdir -p .tools/mac && tar xzf "$T/$F" -C .tools/mac --strip-components=1; rm -rf "$T"
  fi
  export PATH="$PWD/.tools/mac/bin:$PATH"
fi
E=node_modules/electron/dist/Electron.app/Contents/MacOS/Electron
if [ ! -x "$E" ]; then
  say "Fetching the Mac parts. This happens once and takes a few minutes…"
  npm ci --no-fund --no-audit --loglevel=error || npm install --no-fund --no-audit --loglevel=error || stop "The parts could not be fetched. Check your internet and open this again."
  [ -x "$E" ] || node node_modules/electron/install.js || stop "Electron could not be fetched. Check your internet and open this again."
fi
# FFmpeg is only needed for video and sound. Use the one on this Mac, or fetch a copy into this folder.
if [ ! -x bin/ffmpeg ] && ! command -v ffmpeg >/dev/null && [ ! -x /opt/homebrew/bin/ffmpeg ]; then
  say "Fetching FFmpeg for video and sound…"; mkdir -p bin
  (T="$(mktemp -d)" && cd "$T" && npm init -y >/dev/null && npm i --no-fund --no-audit --loglevel=error ffmpeg-static ffprobe-static >/dev/null && { [ -f node_modules/ffmpeg-static/ffmpeg ] || node node_modules/ffmpeg-static/install.js; } && cp node_modules/ffmpeg-static/ffmpeg "$OLDPWD/bin/" && cp "node_modules/ffprobe-static/bin/darwin/$(uname -m | sed 's/x86_64/x64/')/ffprobe" "$OLDPWD/bin/" && chmod +x "$OLDPWD/bin/"*) || say "That part did not work. Everything except video and sound will."
fi
if [ "$1" = "check" ]; then say "Checking everything. Your Mac may ask for permission a few times: please allow it."; MOTE_TEST=maccheck exec "$E" .; fi
say "Mote is opening at the top of your screen. You can close this window."
nohup "$E" . >/dev/null 2>&1 & disown
