#!/usr/bin/env bash
# Usage: scripts/ship-dist.sh <VERSION without v> [OUTPUT_DIR]. Builds mac and Windows at once from the commit
# checked out, uploads the installers to a draft GitHub release, and publishes it only when all four verify.
set -euo pipefail

V="${1:?usage: ship-dist.sh <VERSION> [OUTPUT_DIR]}"
V="${V#v}"
OUT="${2:-$HOME/DomeBreak-dist}"
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Deploy targets are machine-specific and kept out of the repo. Set them in the
# environment or in scripts/deploy.local.env (gitignored).
[ -f "$REPO/scripts/deploy.local.env" ] && . "$REPO/scripts/deploy.local.env"
GH_REPO="TaylorURL/domebreak-com"
DL_BASE="https://download.domebreak.com"

WIN_HOST="${GD_WIN_HOST:?set GD_WIN_HOST (e.g. user@build-box) in the environment or scripts/deploy.local.env}"
WIN_KEY="${GD_WIN_KEY:-$HOME/.ssh/id_ed25519}"
WIN_REPO="${GD_WIN_REPO:?set GD_WIN_REPO (the repo path on the Windows build box)}"
WIN_ARCHES=(x64 arm64)

MAC_ARTIFACTS=(DomeBreak-mac-arm64.dmg DomeBreak-mac-x64.dmg)
WIN_ARTIFACTS=(DomeBreak-win-x64.exe DomeBreak-win-arm64.exe)
ALL_ARTIFACTS=("${MAC_ARTIFACTS[@]}" "${WIN_ARTIFACTS[@]}")

WSSH=(ssh -i "$WIN_KEY" -o ConnectTimeout=15)
WSCP=(scp -i "$WIN_KEY" -o ConnectTimeout=15)
EB="$REPO/node_modules/.bin/electron-builder"

log()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m[warn] %s\033[0m\n' "$*"; }

. "$REPO/scripts/build-lock.sh"
STATUS="" LOGS="" WIN_PID=""

# The lock lasts until this script ends, so it ends only after the Windows build and the uploads have stopped.
finish() {
  trap '' INT TERM HUP
  if [ -n "$WIN_PID" ] && kill -TERM "$WIN_PID" 2>/dev/null; then
    warn "Waiting for the Windows step that is running to end."
  fi
  wait || true
  rm -rf ${STATUS:+"$STATUS"} ${LOGS:+"$LOGS"}
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP
take_build_lock

STATUS="$(mktemp -d -t gd-ship-status)"
LOGS="$(mktemp -d -t gd-ship-logs)"

# Writes OK or FAIL <reason> to $STATUS/<name> and never stops the caller, so one bad arch cannot publish a
# partial release. Run it in the background.
publish() {
  local src="$1" name="$2" local_sz remote_sz
  {
    if [ ! -f "$src" ]; then echo "FAIL missing-local $src" >"$STATUS/$name"; return 0; fi
    local_sz=$(stat -f%z "$src")
    case "$name" in
      *.exe)
        if [ "$(head -c 2 "$src" | xxd -p)" != "4d5a" ]; then
          echo "FAIL pe-magic" >"$STATUS/$name"; return 0
        fi ;;
    esac
    if ! gh release upload "v$V" "$src" --repo "$GH_REPO" --clobber; then
      echo "FAIL upload" >"$STATUS/$name"; return 0
    fi
    remote_sz=$(gh release view "v$V" --repo "$GH_REPO" --json assets --jq ".assets[] | select(.name == \"$name\") | .size" || true)
    if [ "$remote_sz" != "$local_sz" ]; then
      echo "FAIL size local=$local_sz remote=$remote_sz" >"$STATUS/$name"; return 0
    fi
    echo OK >"$STATUS/$name"
    printf '\033[1;32m[up]  %s verified (%s bytes)\033[0m\n' "$name" "$local_sz"
  } >>"$LOGS/$name.log" 2>&1
}

# macOS refuses a downloaded app with a broken seal as "damaged", so a dmg that fails here is never
# published.
seal_ok() {
  local dmg="$1" mp rc=0
  mp=$(hdiutil attach "$dmg" -nobrowse -readonly 2>/dev/null | grep -o '/Volumes/.*' | head -1)
  [ -n "$mp" ] || return 1
  codesign --verify --deep --strict "$mp/DomeBreak.app" 2>/dev/null || rc=1
  hdiutil detach "$mp" -quiet 2>/dev/null || true
  return $rc
}

# Windows phase: refresh the build box from this source tree, build every arch
# natively there, and upload each installer as it lands.
win_phase() {
  set -euo pipefail
  # A stop is handled between steps: cutting the connection would leave the step running on the Windows computer.
  trap 'exit 1' TERM
  trap wait EXIT
  log "Windows: syncing source to $WIN_HOST"
  local tar; tar="$(mktemp -t gddist).tgz"
  tar czf "$tar" -C "$REPO" src electron scripts build public \
      index.html package.json package-lock.json vite.config.js eslint.config.js
  "${WSCP[@]}" "$tar" "$WIN_HOST:_dist_src.tgz"
  rm -f "$tar"
  "${WSSH[@]}" "$WIN_HOST" 'powershell -NoProfile -Command "cd '"$WIN_REPO"'; Remove-Item -Recurse -Force src,electron,scripts,build,public -ErrorAction SilentlyContinue; tar -xzf $env:USERPROFILE\_dist_src.tgz; Remove-Item $env:USERPROFILE\_dist_src.tgz"'

  log "Windows: installing deps + vite build (once)"
  "${WSSH[@]}" "$WIN_HOST" "cd /d $WIN_REPO && npm install --no-audit --no-fund && npm run build"

  local a exe
  for a in "${WIN_ARCHES[@]}"; do
    exe="DomeBreak-win-$a.exe"
    log "Windows: packaging $a"
    "${WSSH[@]}" "$WIN_HOST" "cd /d $WIN_REPO && npx --yes electron-builder --win --$a --publish never"
    "${WSSH[@]}" "$WIN_HOST" 'powershell -NoProfile -Command "Copy-Item '"$WIN_REPO"'\release\'"$exe"' $env:USERPROFILE\'"$exe"' -Force"'
    "${WSCP[@]}" "$WIN_HOST:$exe" "$OUT/$exe"
    # Upload this arch while the next one builds.
    publish "$OUT/$exe" "$exe" &
  done
  wait
}

# mac phase: vite build once, then package, seal-check and upload each arch.
mac_phase() {
  set -euo pipefail
  log "mac: vite build"
  ( cd "$REPO" && npm run build )

  local a dmg
  for a in arm64 x64; do
    dmg="DomeBreak-mac-$a.dmg"
    log "mac: packaging $a"
    ( cd "$REPO" && "$EB" --mac --"$a" --publish never )
    cp -f "$REPO/release/$dmg" "$OUT/$dmg"
    if seal_ok "$OUT/$dmg"; then
      publish "$OUT/$dmg" "$dmg" &     # upload arm64 while x64 builds
    else
      echo "FAIL seal-invalid" >"$STATUS/$dmg"
      warn "$dmg failed its codesign seal — will not publish"
    fi
  done
}

mkdir -p "$OUT"
log "Preflight: draft release v$V"
HEAD_SHA="$(git -C "$REPO" rev-parse HEAD)"
STATE="$(gh release view "v$V" --repo "$GH_REPO" --json isDraft --jq .isDraft 2>/dev/null || echo none)"
if [ "$STATE" = false ]; then echo "v$V is already published. Bump the version first." >&2; exit 1; fi
if [ "$STATE" = none ]; then
  LAST="$(gh release view --repo "$GH_REPO" --json tagName --jq .tagName 2>/dev/null || true)"
  NOTES="$( { [ -n "$LAST" ] && git -C "$REPO" log "$LAST..HEAD" --pretty='- %s' 2>/dev/null; } || git -C "$REPO" log -1 --pretty='- %s')"
  gh release create "v$V" --repo "$GH_REPO" --draft --target "$HEAD_SHA" --title "DomeBreak $V" --notes "$NOTES"
fi

# Kick both machines off concurrently. Windows is the long pole, so start it
# first and let mac run alongside it.
win_phase & WIN_PID=$!
mac_phase

log "Waiting for all builds + uploads to finish"
wait "$WIN_PID" || true
WIN_PID=""
wait   # any remaining background publishes

# Gate: every artifact must have verified OK before the draft is published, so a
# partial release is never visible to players.
FAILED=0
for name in "${ALL_ARTIFACTS[@]}"; do
  st="$(cat "$STATUS/$name" 2>/dev/null || echo 'FAIL no-status')"
  if [ "$st" = OK ]; then
    printf '  \033[1;32mOK\033[0m   %s\n' "$name"
  else
    printf '  \033[1;31mFAIL\033[0m %s — %s\n' "$name" "$st"
    if [ -s "$LOGS/$name.log" ]; then sed 's/^/       | /' "$LOGS/$name.log"; fi
    FAILED=1
  fi
done
if [ "$FAILED" -ne 0 ]; then
  echo
  echo "One or more artifacts failed to build/upload/verify. The release is still" >&2
  echo "a draft, so players are unaffected. Fix and re-run." >&2
  exit 1
fi

# The game and the site read latest.json as the version players can install.
log "Publishing v$V"
printf '{"version":"%s"}\n' "$V" >"$STATUS/latest.json"
gh release upload "v$V" "$STATUS/latest.json" --repo "$GH_REPO" --clobber
gh release edit "v$V" --repo "$GH_REPO" --draft=false --latest

log "Verifying stable download URLs"
for name in "${ALL_ARTIFACTS[@]}"; do
  code=$(curl -fsSL -o /dev/null -w '%{http_code}' -I "$DL_BASE/$name" || echo 000)
  if [ "$code" = 200 ]; then printf '  \033[1;32m200\033[0m  %s/%s\n' "$DL_BASE" "$name"
  else printf '  \033[1;31m%s\033[0m  %s/%s\n' "$code" "$DL_BASE" "$name"; FAILED=1; fi
done
lj=$(curl -fsSL "https://github.com/$GH_REPO/releases/latest/download/latest.json" || true)
announced=$(node -pe 'try{JSON.parse(process.argv[1]).version}catch(e){""}' "$lj" 2>/dev/null || echo "")
if [ "$announced" = "$V" ]; then printf '  \033[1;32m200\033[0m  latest.json (v%s)\n' "$V"
else printf '  \033[1;31mBAD\033[0m  latest.json announces "%s", expected "%s"\n' "$announced" "$V"; FAILED=1; fi
[ "$FAILED" -eq 0 ] || { echo "The published downloads did not verify." >&2; exit 1; }

log "Installers published and verified for v$V"
echo "  release: https://github.com/$GH_REPO/releases/tag/v$V"
for name in "${ALL_ARTIFACTS[@]}"; do echo "  stable:  $DL_BASE/$name"; done
