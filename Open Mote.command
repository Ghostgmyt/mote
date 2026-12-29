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
# It has a name of its own, or the Mac would mix up what it and the downloaded Mote are allowed to do.
# A real Mac app around it, made on this Mac: its own name and picture, its own line in System Settings, and from now on it opens with a double-click. If any of this does not work, Mote opens without it.
make_app() {
  local V A="Mote.app" P I; V="$(node -p 'require("./package.json").version')-$(node -p 'require("./node_modules/electron/package.json").version')-t"; [ "$(cat "$A/Contents/Resources/app/made" 2>/dev/null)" = "$V" ] && return 0
  say "Making Mote.app…"; rm -rf ./Mote.app; cp -cR node_modules/electron/dist/Electron.app "$A" 2>/dev/null || { rm -rf ./Mote.app; cp -R node_modules/electron/dist/Electron.app "$A"; } || return 1
  P="$A/Contents/Info.plist"; set_it() { /usr/libexec/PlistBuddy -c "Set :$1 $3" "$P" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :$1 $2 $3" "$P"; }
  set_it CFBundleName string "Mote Test" && set_it CFBundleDisplayName string "Mote Test" && set_it CFBundleIdentifier string app.mote.test && set_it LSUIElement bool true || return 1
  set_it NSCameraUsageDescription string "The mirror shows you what your camera sees. Nothing is saved or sent."; set_it NSAppleEventsUsageDescription string "Mote looks at the file or page you have open, so it can offer to help with it."; set_it NSCalendarsUsageDescription string "Mote shows your next meetings."
  I="$(mktemp -d)/m.iconset"; mkdir -p "$I"; for s in 16 32 128 256; do sips -z $s $s assets/icon.png --out "$I/icon_${s}x$s.png" >/dev/null 2>&1; sips -z $((s*2)) $((s*2)) assets/icon.png --out "$I/icon_${s}x$s@2x.png" >/dev/null 2>&1; done; iconutil -c icns "$I" -o "$A/Contents/Resources/electron.icns" 2>/dev/null
  mkdir -p "$A/Contents/Resources/app" && printf '{"name":"mote","productName":"Mote","version":"%s","type":"module","main":"main.js"}' "${V%%-*}" > "$A/Contents/Resources/app/package.json" && printf '%s' "$PWD" > "$A/Contents/Resources/app/home" && cp tools/mac-start.js "$A/Contents/Resources/app/main.js" && printf '%s' "$V" > "$A/Contents/Resources/app/made" || return 1
  xattr -cr "$A" 2>/dev/null; codesign --force --deep --sign - "$A" >/dev/null 2>&1 && codesign --verify "$A" 2>/dev/null || { rm -rf ./Mote.app; return 1; }   # half made is worse than not made
}
if [ "$1" = "check" ]; then say "Checking everything. Your Mac may ask for permission a few times: please allow it."; MOTE_TEST=maccheck exec "$E" .; fi
up() { pgrep -f "$PWD/Mote.app/Contents/MacOS/Electron" >/dev/null || pgrep -f "$PWD/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" >/dev/null; }
pkill -f "$PWD/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" 2>/dev/null; pkill -f "$PWD/Mote.app/Contents/MacOS/Electron" 2>/dev/null; sleep 1
if make_app && open "$PWD/Mote.app"; then for i in 1 2 3 4 5 6 7 8; do sleep 1; up && break; done; fi
if up; then say "Mote is at the top of your screen. Next time, just double-click Mote in this folder. You can close this window."; exit 0; fi
nohup "$E" . >/dev/null 2>&1 & disown
sleep 3; up && say "Mote is at the top of your screen. You can close this window." || say "Mote did not start. Please send a photo of this window."
