#!/usr/bin/env bash
# Обновление AI Photo Studio на сервере: git pull → yarn install → сборка → статика фронта → рестарт бэкенда.
# Запуск — от владельца /opt/ai-photo-studio, не от root: yarn install выполняет скрипты npm-пакетов.
#
#   bash deploy/scripts/deploy.sh             обычное обновление
#   bash deploy/scripts/deploy.sh --no-pull   собрать то, что в рабочей копии (откат: git checkout <коммит>)
#   bash deploy/scripts/deploy.sh --force     перезапустить, даже если идут генерации, — они прервутся
#
# Root нужен трём шагам — копированию статики, проверке базы и рестарту, их выполняет sudo.
set -Eeuo pipefail

APP_DIR=/opt/ai-photo-studio
APP_USER=ai-photo-studio
SERVICE=ai-photo-studio-backend
STATIC_DIR=/var/www/ai-photo-studio
DIST_DIR="$APP_DIR/apps/frontend/dist"
DATABASE_PATH=/var/lib/ai-photo-studio/ai-photo-studio.sqlite
BACKEND_PORT=5500
STARTUP_TIMEOUT_S=60
# старые файлы сборки фронта: открытая до деплоя вкладка ещё может их подгрузить
ASSETS_KEEP_DAYS=7

# сборка на сервере ничего не отправляет наружу
export TURBO_TELEMETRY_DISABLED=1 YARN_ENABLE_TELEMETRY=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0

log() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die() {
  printf '\033[31mОшибка:\033[0m %s\n' "$*" >&2
  exit 1
}
trap 'printf "\033[31mОшибка\033[0m в строке %s: %s\n" "$LINENO" "$BASH_COMMAND" >&2' ERR

PULL=1
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --no-pull) PULL=0 ;;
    --force) FORCE=1 ;;
    -h | --help)
      sed -n '2,9s/^# \{0,1\}//p' "$0"
      exit 0
      ;;
    *) die "неизвестный аргумент: $arg (--help — справка)" ;;
  esac
done

[ "$(id -u)" -ne 0 ] || die "запускайте от владельца $APP_DIR, а не от root: yarn install выполняет скрипты npm-пакетов"
OWNER=$(stat -c %U "$APP_DIR")
[ "$OWNER" = "$(id -un)" ] || die "запускайте от владельца $APP_DIR — $OWNER"
[ -f "/etc/systemd/system/$SERVICE.service" ] || die "сервис $SERVICE не установлен — сначала sudo bash deploy/scripts/install.sh"
cd "$APP_DIR"

if [ "$PULL" -eq 1 ]; then
  log "git pull"
  git symbolic-ref -q HEAD >/dev/null ||
    die "рабочая копия не на ветке (откат?): соберите её с --no-pull или вернитесь на ветку — git checkout main"
  git pull --ff-only
fi

REVISION=$(git rev-parse --short HEAD)
log "Сборка $REVISION"
corepack yarn install --immutable
corepack yarn build

log "Идущие генерации"
ACTIVE=$(sudo -u "$APP_USER" env DATABASE_PATH="$DATABASE_PATH" \
  node --disable-warning=ExperimentalWarning deploy/scripts/active-generations.mjs)
if [ "$ACTIVE" -gt 0 ] && [ "$FORCE" -eq 0 ]; then
  die "идут генерации: $ACTIVE. Рестарт их прервёт, а потраченные кредиты не вернутся. Сборка готова — повторите позже с --no-pull или сейчас с --force"
fi
echo "идёт: $ACTIVE"

log "Статика фронта → $STATIC_DIR"
sudo install -d -m 0755 "$STATIC_DIR"
# Сначала всё, кроме index.html: когда браузер получит новый index.html, его файлы уже на месте
sudo find "$DIST_DIR" -mindepth 1 -maxdepth 1 ! -name index.html -exec cp -R -t "$STATIC_DIR" {} +
sudo install -m 0644 "$DIST_DIR/index.html" "$STATIC_DIR/.index.html.new"
sudo mv -f "$STATIC_DIR/.index.html.new" "$STATIC_DIR/index.html"
# файлы текущей сборки только что перезаписаны, старше срока — только файлы прошлых сборок
sudo find "$STATIC_DIR/assets" -type f -mtime +"$ASSETS_KEEP_DAYS" -delete

log "Рестарт бэкенда"
sudo systemctl restart "$SERVICE"
for ((second = 0; second < STARTUP_TIMEOUT_S; second++)); do
  if ss -Hltn "sport = :$BACKEND_PORT" | grep -q .; then
    log "Готово: работает $REVISION"
    exit 0
  fi
  sleep 1
done

sudo journalctl -u "$SERVICE" -n 40 --no-pager >&2
die "бэкенд не начал слушать порт $BACKEND_PORT за $STARTUP_TIMEOUT_S с — журнал выше"
