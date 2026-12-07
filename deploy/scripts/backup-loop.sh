#!/bin/sh
set -eu
trap 'exit 0' TERM INT

while :; do
  sleep 86400 & wait "$!"
  node /app/ops/backup-db.mjs
done
