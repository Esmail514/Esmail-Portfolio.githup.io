#!/usr/bin/env bash
set -euo pipefail

REVISION="${1:?Usage: release.sh <revision> <tarball>}"
ARCHIVE="${2:?Usage: release.sh <revision> <tarball>}"

if [[ ! "$REVISION" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$ || "$REVISION" == *".."* ]]; then
  echo "Invalid revision identifier: $REVISION" >&2
  exit 1
fi

if [[ ! -f "$ARCHIVE" || -L "$ARCHIVE" ]]; then
  echo "Release archive not found or invalid: $ARCHIVE" >&2
  exit 1
fi

APP_ROOT="${PORTFOLIO_APP_ROOT:-/srv/apps/portfolio}"
RELEASES_DIR="$APP_ROOT/releases"
SHARED_DIR="$APP_ROOT/shared"
DATA_DIR="$SHARED_DIR/data/analytics"
ENV_FILE="$SHARED_DIR/runtime.env"
CURRENT_LINK="$APP_ROOT/current"
SERVICE_NAME="${PORTFOLIO_SERVICE_NAME:-esmail-portfolio.service}"

mkdir -p "$RELEASES_DIR" "$DATA_DIR"
chmod 700 "$SHARED_DIR"

exec 9>"$APP_ROOT/deploy.lock"
flock -x 9

if [[ ! -f "$ENV_FILE" ]]; then
  TOKEN="$(node -e "console.log(require('node:crypto').randomBytes(24).toString('hex'))")"
  cat >"$ENV_FILE" <<EOF
NODE_ENV=production
HOST=127.0.0.1
PORT=3050
TRUST_PROXY=true
PROXY_MODE=cloudflare
TRUST_GEO_HEADERS=false
GEOIP_ENABLED=true
NEXT_PUBLIC_SITE_URL=https://esmailx.com
ANALYTICS_DATA_DIR=$DATA_DIR
ANALYTICS_ADMIN_TOKEN=$TOKEN
EOF
  chmod 600 "$ENV_FILE"
fi

PORT="$(grep -E '^PORT=' "$ENV_FILE" | tail -n 1 | cut -d= -f2- || true)"
PORT="${PORT:-3050}"

STAGE_DIR="$(mktemp -d "$RELEASES_DIR/.staging-${REVISION}-XXXXXX")"
cleanup_stage() {
  rm -rf "$STAGE_DIR"
}
trap cleanup_stage EXIT

python3 - "$ARCHIVE" "$STAGE_DIR" <<'PY'
import os
from pathlib import Path, PurePosixPath
import shutil
import sys
import tarfile

archive = Path(sys.argv[1])
stage = Path(sys.argv[2]).resolve()

with tarfile.open(archive, "r:gz") as bundle:
    members = bundle.getmembers()
    for member in members:
        raw_name = member.name
        if not raw_name or "\x00" in raw_name or "\\" in raw_name:
            raise SystemExit(f"Unsafe archive entry name: {raw_name!r}")
        if raw_name.startswith("/"):
            raise SystemExit(f"Absolute archive path rejected: {raw_name!r}")
        parts = PurePosixPath(raw_name).parts
        if ".." in parts:
            raise SystemExit(f"Path traversal entry rejected: {raw_name!r}")
        if member.issym() or member.islnk():
            raise SystemExit(f"Link entry rejected in archive: {raw_name!r}")
        if member.isdev() or member.isfifo() or member.ischr() or member.isblk():
            raise SystemExit(f"Special device entry rejected in archive: {raw_name!r}")
        if not (member.isfile() or member.isdir()):
            raise SystemExit(f"Unsupported entry type in archive: {raw_name!r}")

    for member in members:
        rel = PurePosixPath(member.name)
        if rel.parts == () or rel.parts == (".",):
            continue
        dest = (stage / Path(*rel.parts)).resolve()
        if os.path.commonpath([str(stage), str(dest)]) != str(stage):
            raise SystemExit(f"Escaping archive entry rejected: {member.name!r}")
        if member.isdir():
            dest.mkdir(parents=True, exist_ok=True)
        elif member.isfile():
            dest.parent.mkdir(parents=True, exist_ok=True)
            src = bundle.extractfile(member)
            if src is None:
                raise SystemExit(f"Unable to read archive file: {member.name!r}")
            with src, dest.open("wb") as out:
                shutil.copyfileobj(src, out)
            dest.chmod(member.mode & 0o755)
PY

if [[ ! -f "$STAGE_DIR/out/index.html" || ! -f "$STAGE_DIR/scripts/serve.mjs" ]]; then
  echo "Release archive is missing required out/index.html or scripts/serve.mjs" >&2
  exit 1
fi

RELEASE_DIR_NAME="$REVISION"
if [[ -e "$RELEASES_DIR/$RELEASE_DIR_NAME" || -L "$RELEASES_DIR/$RELEASE_DIR_NAME" ]]; then
  RELEASE_DIR_NAME="${REVISION}-$(date -u +%Y%m%dT%H%M%SZ)-$$"
fi
TARGET_DIR="$RELEASES_DIR/$RELEASE_DIR_NAME"

python3 - "$RELEASES_DIR" "$TARGET_DIR" <<'PY'
import os
import sys

releases = os.path.realpath(sys.argv[1])
target = os.path.realpath(sys.argv[2])
if target == releases or os.path.commonpath([releases, target]) != releases:
    raise SystemExit(f"Resolved target directory escapes releases dir: {target}")
PY

mv "$STAGE_DIR" "$TARGET_DIR"
trap - EXIT

PREVIOUS_TARGET=""
if [[ -L "$CURRENT_LINK" ]]; then
  PREVIOUS_TARGET="$(readlink "$CURRENT_LINK")"
fi

switch_current() {
  local target="$1"
  ln -sfn "$target" "$APP_ROOT/.current.next"
  mv -Tf "$APP_ROOT/.current.next" "$CURRENT_LINK"
}

check_health() {
  local attempts=20
  local i
  for ((i = 1; i <= attempts; i++)); do
    if curl --connect-timeout 2 --max-time 5 -fsS -H "X-Health-Check: 1" "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1 \
      && curl --connect-timeout 2 --max-time 5 -fsS -H "X-Health-Check: 1" "http://127.0.0.1:${PORT}/" >/dev/null 2>&1 \
      && curl --connect-timeout 2 --max-time 5 -fsS -H "X-Health-Check: 1" "http://127.0.0.1:${PORT}/ar/" >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done
  return 1
}

switch_current "releases/$RELEASE_DIR_NAME"
systemctl --user restart "$SERVICE_NAME"

if ! check_health; then
  echo "Health check failed for release $RELEASE_DIR_NAME on port $PORT" >&2
  if [[ -n "$PREVIOUS_TARGET" && -d "$APP_ROOT/$PREVIOUS_TARGET" ]]; then
    echo "Rolling back to $PREVIOUS_TARGET..." >&2
    switch_current "$PREVIOUS_TARGET"
    systemctl --user restart "$SERVICE_NAME" || true
  fi
  exit 1
fi

printf '%s\n' "$REVISION" >"$APP_ROOT/current-revision"

# Keep ProjectOS db-sync worker files in sync with the deployed release
DB_SYNC_DIR="$SHARED_DIR/db-sync"
if [[ -d "$DB_SYNC_DIR" && -d "$TARGET_DIR/scripts/projectos" ]]; then
  db_sync_changed=0
  for script_name in client.mjs schema.mjs sync.mjs; do
    src_file="$TARGET_DIR/scripts/projectos/$script_name"
    dst_file="$DB_SYNC_DIR/$script_name"
    if [[ -f "$src_file" && ! -L "$src_file" && ! -L "$dst_file" ]] && ! cmp -s "$src_file" "$dst_file"; then
      cp "$src_file" "$dst_file"
      db_sync_changed=1
    fi
  done
  if [[ "$db_sync_changed" -eq 1 ]] && systemctl --user is-active --quiet esmail-portfolio-db-sync.service; then
    systemctl --user restart esmail-portfolio-db-sync.service || true
  fi
fi

# Keep the 5 newest releases (never deleting current)
CURRENT_NAME="$(basename "$(readlink -f "$CURRENT_LINK")")"
mapfile -t OLD_RELEASES < <(ls -1dt "$RELEASES_DIR"/*/ 2>/dev/null | sed 's:/$::' | tail -n +6 || true)
for rel in "${OLD_RELEASES[@]}"; do
  [[ -n "$rel" ]] || continue
  if [[ "$(basename "$rel")" != "$CURRENT_NAME" ]]; then
    rm -rf "$rel"
  fi
done

echo "Deployed Esmail Portfolio release $REVISION ($RELEASE_DIR_NAME) to $APP_ROOT (port $PORT)"
