#!/usr/bin/env bash
# Usage: scripts/deploy-site.sh <VERSION>. Deploys nothing (Vercel deploys main on merge); it checks
# that domebreak.com/version.json, which ship-dist.sh stamps, announces this version.
set -euo pipefail

V="${1:?usage: deploy-site.sh <VERSION>}"
V="${V#v}"

log() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }

log "Verifying production"
vj=$(curl -fsS "https://domebreak.com/version.json" || true)
echo "version.json: $vj"
got=$(node -pe 'try{JSON.parse(process.argv[1]).version}catch(e){""}' "$vj" 2>/dev/null || echo "")
if [ "$got" != "$V" ]; then
  echo "version.json announces '$got', expected '$V' — the download host's" >&2
  echo "latest.json was never stamped for this release, so the installers are" >&2
  echo "not published. Run ship-dist.sh for v$V first." >&2
  exit 1
fi
# The game reads version.json cross-origin, so a redirect or a missing CORS header stops every
# desktop client from ever seeing another update.
hdr=$(curl -fsSI "https://domebreak.com/version.json" || true)
grep -qiE '^HTTP/.* 200' <<<"$hdr" || { echo "version.json is not a direct 200:" >&2; echo "$hdr" >&2; exit 1; }
grep -qiE '^access-control-allow-origin: \*' <<<"$hdr" || {
  echo "version.json is missing 'access-control-allow-origin: *' — update checks" >&2
  echo "cannot read it cross-origin. Fix the header rule in web/vercel.json." >&2
  echo "$hdr" >&2
  exit 1
}

log "Website live on v$V"
