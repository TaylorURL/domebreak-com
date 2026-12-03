#!/usr/bin/env bash
# Usage: scripts/build-dist.sh [OUTPUT_DIR] (default ~/DomeBreak-dist). Builds the macOS dmgs here and the
# Windows exes natively on the PC over SSH (GD_WIN_HOST, GD_WIN_REPO), from this same source.
set -euo pipefail

OUT="${1:-$HOME/DomeBreak-dist}"
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Deploy targets are machine-specific and kept out of the repo. Set them in the
# environment or in scripts/deploy.local.env (gitignored).
[ -f "$REPO/scripts/deploy.local.env" ] && . "$REPO/scripts/deploy.local.env"
WIN_HOST="${GD_WIN_HOST:?set GD_WIN_HOST (e.g. user@build-box) in the environment or scripts/deploy.local.env}"
WIN_KEY="${GD_WIN_KEY:-$HOME/.ssh/id_ed25519}"
WIN_REPO="${GD_WIN_REPO:?set GD_WIN_REPO (the repo path on the Windows build box)}"
# No ia32: Electron 44 ships no 32-bit Windows build.
WIN_ARCHES=(x64 arm64)
SSH=(ssh -i "$WIN_KEY" -o ConnectTimeout=12)
SCP=(scp -i "$WIN_KEY" -o ConnectTimeout=12)

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

mkdir -p "$OUT"
cd "$REPO"

log "Building macOS installers (.dmg) locally — Apple Silicon + Intel"
npm run electron:build:mac
cp -f release/DomeBreak-mac-*.dmg "$OUT"/
log "macOS installers copied to $OUT"

log "Syncing current source to Windows ($WIN_HOST)"
TAR="$(mktemp -t gddist).tgz"
# scripts/ holds npm's postinstall, and build/ the icons and the afterPack hook that electron-builder
# loads on every platform.
tar czf "$TAR" src electron scripts build public/icons public/brand public/data \
    index.html package.json package-lock.json vite.config.js eslint.config.js
"${SCP[@]}" "$TAR" "$WIN_HOST:_dist_src.tgz"
rm -f "$TAR"
# Replace code dirs (honors deletions); keep node_modules, public/assets, .env*.
"${SSH[@]}" "$WIN_HOST" 'powershell -NoProfile -Command "cd '"$WIN_REPO"'; Remove-Item -Recurse -Force src,electron,scripts,build,public\icons,public\brand,public\data -ErrorAction SilentlyContinue; tar -xzf $env:USERPROFILE\_dist_src.tgz; Remove-Item $env:USERPROFILE\_dist_src.tgz"'

# One NSIS run per arch: a multi-arch run makes one combined installer, and each arch needs its own
# download.
log "Building Windows installers (.exe) on the PC — ${WIN_ARCHES[*]}"
WIN_BUILD="cd /d $WIN_REPO && npm install --no-audit --no-fund && npm run build"
for a in "${WIN_ARCHES[@]}"; do
    WIN_BUILD="$WIN_BUILD && npx --yes electron-builder --win --$a --publish never"
done
"${SSH[@]}" "$WIN_HOST" "$WIN_BUILD"

# Stage each build into the home dir first so scp fetches by a simple
# home-relative name (Windows OpenSSH scp is unreliable with absolute paths).
log "Collecting Windows installers"
for a in "${WIN_ARCHES[@]}"; do
    "${SSH[@]}" "$WIN_HOST" 'powershell -NoProfile -Command "Copy-Item '"$WIN_REPO"'\release\DomeBreak-win-'"$a"'.exe $env:USERPROFILE\DomeBreak-win-'"$a"'.exe -Force"'
    "${SCP[@]}" "$WIN_HOST:DomeBreak-win-$a.exe" "$OUT/DomeBreak-win-$a.exe"
done

log "Done. Distributables in $OUT:"
ls -lh "$OUT" | grep -iE 'DomeBreak-(mac|win)-' || true
