#!/usr/bin/env bash
set -euo pipefail

git fetch --quiet origin main
if [ -n "$(git status --porcelain)" ] || [ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]; then
  echo "Deploy from a clean checkout of origin/main." >&2
  exit 1
fi

# Never publish a sibling checkout's manual or a local development origin.
unset MANUAL_REPO MANUAL_REF
MANUAL_SOURCE=remote STATIC_EXPORT=1 SITE_URL=https://ocracloud.com npm run build
npx --yes wrangler@4.149.0 deploy
