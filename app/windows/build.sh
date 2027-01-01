#!/usr/bin/env bash
# Builds the Windows program: one setup file with the server, the web app, Node.js, yt-dlp and ffmpeg.
# Runs on Linux after `pnpm install`; needs makensis (package nsis), curl and unzip.
# Usage: build.sh <output directory>          Result: <output directory>/Reaper-Setup.exe
#
# Installed, everything lies in one folder, which is also the server's working directory (see reaper.nsi).
set -euo pipefail

NODE_VERSION=24.24.0
NODE_SHA256=97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc
FFMPEG_VERSION=9.1
FFMPEG_SHA256=b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd

OUT=$(realpath -m "$1")
APP=$(realpath "$(dirname "$0")/..")
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT
STAGE="$WORK/stage"
mkdir -p "$OUT" "$STAGE/tools" "$STAGE/licences" "$STAGE/node_modules"

fetch() {
  curl -sSfL --retry 3 -o "$WORK/$2" "$1"
  echo "$3  $WORK/$2" | sha256sum --check --quiet
}

fetch "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-win-x64.zip" node.zip "$NODE_SHA256"
unzip -qj "$WORK/node.zip" '*/node.exe' -d "$STAGE/tools"
unzip -qp "$WORK/node.zip" "node-v$NODE_VERSION-win-x64/LICENSE" > "$STAGE/licences/node.txt"

fetch "https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-$FFMPEG_VERSION-essentials_build.zip" ffmpeg.zip "$FFMPEG_SHA256"
unzip -qj "$WORK/ffmpeg.zip" '*/bin/ffmpeg.exe' '*/bin/ffprobe.exe' -d "$STAGE/tools"
unzip -qp "$WORK/ffmpeg.zip" '*/LICENSE' > "$STAGE/licences/ffmpeg.txt"
unzip -qp "$WORK/ffmpeg.zip" '*/README.txt' > "$STAGE/licences/ffmpeg-build.txt"

# Always the newest: an old yt-dlp is soon of no use, and it updates itself anyway once it is installed.
YTDLP=https://github.com/yt-dlp/yt-dlp/releases/latest/download
curl -sSfL --retry 3 -o "$WORK/sums" "$YTDLP/SHA2-256SUMS"
fetch "$YTDLP/yt-dlp.exe" yt-dlp.exe "$(awk '$2 == "yt-dlp.exe" { print $1 }' "$WORK/sums")"
mv "$WORK/yt-dlp.exe" "$STAGE/tools/"
# YouTube needs a JavaScript runtime, and Node.js is there.
echo "--js-runtimes node" > "$STAGE/tools/yt-dlp.conf"

cd "$APP"
pnpm exec tsc -p server/tsconfig.json --outDir "$STAGE/server"
pnpm exec expo export -p web --output-dir "$STAGE/public"
echo '{ "type": "module" }' > "$STAGE/package.json"
# What the server imports, with what that needs itself.
for name in yazl buffer-crc32 qrcode-generator; do cp -rL "../node_modules/$name" "$STAGE/node_modules/"; done
cp ../LICENSE "$STAGE/licences/reaper.txt"
cp ../THIRD_PARTY_NOTICES.md "$STAGE/licences/third-party.md"

VERSION=$(node -pe "require('./app.json').expo.version")
makensis -V2 -DOUT="$STAGE/Reaper.exe" -DVERSION="$VERSION" windows/launcher.nsi
makensis -V2 -DOUT="$OUT/Reaper-Setup.exe" -DVERSION="$VERSION" -DSTAGE="$STAGE" windows/reaper.nsi
