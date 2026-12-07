#!/usr/bin/env bash
set -Eeuo pipefail

# shellcheck source=deploy/scripts/compose-common.sh
. "$(dirname "${BASH_SOURCE[0]}")/compose-common.sh"

pull=1
force=0
for arg in "$@"; do
  case "$arg" in
    --no-pull) pull=0 ;;
    --force) force=1 ;;
    --help | -h)
      echo 'sudo bash deploy/scripts/deploy.sh [--no-pull] [--force]'
      exit 0 ;;
    *) die "Неизвестный аргумент: $arg" ;;
  esac
done

check_docker
load_target
lock_deployment
if [ "$mode" != proxy ] && [ ! -s "$state/certs/live/$host/fullchain.pem" ]; then
  die 'Установка ещё не завершена. Повторите install.sh'
fi
if [ "$pull" -eq 1 ]; then
  log 'Загрузка обновления из Git'
  owner=$(stat -c '%U' "$repo")
  if [ "$(id -u)" -eq 0 ] && [ "$owner" != root ]; then
    runuser -u "$owner" -- git -C "$repo" pull --ff-only
  else
    git -C "$repo" pull --ff-only
  fi
fi
log 'Сборка образов'
compose build backend web
prepare_running_stack "$force"
if [ "$mode" = proxy ]; then
  render_vhost ai-photo-studio-proxy-mode.conf
else
  render_vhost ai-photo-studio.conf
fi
log 'Обновление контейнеров'
compose up -d --wait --wait-timeout 120
compose exec -T web nginx -t
compose exec -T web nginx -s reload
probe_web
