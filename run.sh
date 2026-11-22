#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[ -d node_modules ] || npm ci
npx vite build --logLevel warn
exec npx vite preview --open "$@"
