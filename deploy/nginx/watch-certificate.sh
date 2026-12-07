#!/bin/sh

marker=/etc/letsencrypt/.studio-reload
last=$(stat -c '%Y' "$marker" 2>/dev/null || true)
(
  while sleep 60; do
    current=$(stat -c '%Y' "$marker" 2>/dev/null || true)
    if [ "$current" != "$last" ] && nginx -t && nginx -s reload; then
      last=$current
    fi
  done
) </dev/null &
