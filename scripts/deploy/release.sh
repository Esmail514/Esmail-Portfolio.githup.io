#!/usr/bin/env bash
set -euo pipefail

REVISION="${1:?Usage: release.sh <revision> <tarball>}"
ARCHIVE="${2:?Usage: release.sh <revision> <tarball>}"

if [[ ! "$REVISION" =~ ^[a-zA-Z0-9._-]+$ ]]; then
  echo "Invalid revision identifier: $REVISION" >&2
  exit 1
fi

if [[ ! -f "$ARCHIVE" ]]; then
  echo "Release archive not found: $ARCHIVE" >&2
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

tar -xzf "$ARCHIVE" -C "$STAGE_DIR"

if [[ ! -f "$STAGE_DIR/out/index.html" || ! -f "$STAGE_DIR/scripts/serve.mjs" ]]; then
  echo "Release archive is missing required out/index.html or scripts/serve.mjs" >&2
  exit 1
fi

TARGET_DIR="$RELEASES_DIR/$REVISION"
rm -rf "$TARGET_DIR"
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
    if curl -fsS -H "X-Health-Check: 1" "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1 \
      && curl -fsS -H "X-Health-Check: 1" "http://127.0.0.1:${PORT}/" >/dev/null 2>&1 \
      && curl -fsS -H "X-Health-Check: 1" "http://127.0.0.1:${PORT}/ar/" >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done
  return 1
}

switch_current "releases/$REVISION"
systemctl --user restart "$SERVICE_NAME"

if ! check_health; then
  echo "Health check failed for release $REVISION on port $PORT" >&2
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
    if [[ -f "$src_file" ]] && ! cmp -s "$src_file" "$dst_file"; then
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

echo "Deployed Esmail Portfolio release $REVISION to $APP_ROOT (port $PORT)"
