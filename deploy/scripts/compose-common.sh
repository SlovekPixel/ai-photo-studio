# Подключается из install.sh и deploy.sh.
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
export STUDIO_STATE_DIR=${STUDIO_STATE_DIR:-/var/lib/ai-photo-studio-compose}
state=$STUDIO_STATE_DIR

log() { printf '\n==> %s\n' "$*"; }
die() { printf 'Ошибка: %s\n' "$*" >&2; exit 1; }

check_docker() {
  [[ $state = /* && $state != / ]] || die 'STUDIO_STATE_DIR должен быть абсолютным путём к каталогу данных'
  docker info --format '{{.ServerVersion}}' >/dev/null || die 'Запустите Docker и проверьте доступ текущего пользователя к нему'
  docker compose version || die 'Установите Docker Compose v2'
}

lock_deployment() {
  exec 9>"$state/deploy.lock"
  flock -n 9 || die 'Установка или обновление уже запущены'
}

load_target() {
  [ -f "$state/target" ] || die 'Сначала запустите deploy/scripts/install.sh'
  {
    read -r mode
    read -r host
  } <"$state/target"
  case "$mode" in
    proxy | domain | ip) ;;
    *) die 'Неизвестный режим в файле target';;
  esac
}

compose() {
  local override=compose.tls.yml
  if [ "$mode" = proxy ]; then override=compose.proxy.yml; fi
  docker compose --project-directory "$repo/deploy" --env-file /dev/null \
    -f "$repo/deploy/compose.yml" -f "$repo/deploy/$override" "$@"
}

render_vhost() {
  local template=$1
  local filters=(-e "s/__DOMAIN__/$host/g")
  if [ "$mode" = ip ] && [ "$template" = ai-photo-studio.conf ]; then
    filters+=(-e '/# BEGIN DOMAIN TLS DEFAULT/,/# END DOMAIN TLS DEFAULT/d'
      -e 's/^\( *listen .*443 ssl\);/\1 default_server;/')
  fi
  sed "${filters[@]}" "$repo/deploy/nginx/$template" >"$state/vhosts/site.conf.new"
  mv -f -- "$state/vhosts/site.conf.new" "$state/vhosts/site.conf"
}

prepare_running_stack() {
  local force=$1
  local running
  running=$(compose ps -q --status running backend)
  [ -n "$running" ] || return 0
  local active
  active=$(compose exec -T backend node /app/ops/active-generations.mjs)
  [[ $active =~ ^[0-9]+$ ]] || die 'Не удалось прочитать состояние генераций'
  if [ "$active" -gt 0 ] && [ "$force" -eq 0 ]; then
    die "Идёт генераций: $active. Повторите после завершения или укажите --force"
  fi
  log 'Снимок SQLite перед обновлением'
  compose exec -T backend node /app/ops/backup-db.mjs
}

probe_web() {
  local attempt
  for attempt in 1 2 3 4 5; do
    if compose exec -T backend node /app/ops/probe-web.mjs "$host"; then return 0; fi
    sleep 2
  done
  die 'Веб-интерфейс или API недоступны. Проверьте журналы контейнеров'
}
