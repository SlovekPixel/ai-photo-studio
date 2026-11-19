#!/usr/bin/env bash
# Обновление AI Photo Studio на сервере: git pull → yarn install → сборка → статика фронта → рестарт бэкенда.
#
#   bash deploy/scripts/deploy.sh             обычное обновление
#   bash deploy/scripts/deploy.sh --no-pull   собрать то, что в рабочей копии (откат: git checkout <коммит>)
#   bash deploy/scripts/deploy.sh --force     перезапустить, даже если идут генерации, — они прервутся
#
# Запуск — от root или от владельца /opt/ai-photo-studio с sudo. Сборка всегда идёт от владельца репозитория,
# не от root: yarn install и сборка выполняют код npm-пакетов. Приоритет сборки низкий (nice) —
# работающий бэкенд и соседние сервисы на сервере её не замечают.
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
      sed -n '2,10s/^# \{0,1\}//p' "$0"
      exit 0
      ;;
    *) die "неизвестный аргумент: $arg (--help — справка)" ;;
  esac
done

OWNER=$(stat -c %U "$APP_DIR")
[ "$OWNER" != root ] ||
  die "владелец $APP_DIR — root, а сборку от root не запускаем: заведите для неё пользователя (deploy/README.md, «Первый запуск»)"
if [ "$(id -u)" -eq 0 ]; then
  # runuser оставляет окружение (телеметрия выключена) и ставит HOME владельца — там кэши corepack и Yarn
  as_owner() { runuser -u "$OWNER" -- "$@"; }
  as_root() { "$@"; }
else
  [ "$OWNER" = "$(id -un)" ] || die "запускайте от root или от владельца $APP_DIR — $OWNER"
  as_owner() { "$@"; }
  as_root() { sudo "$@"; }
fi
[ -f "/etc/systemd/system/$SERVICE.service" ] || die "сервис $SERVICE не установлен — сначала sudo bash deploy/scripts/install.sh"
cd "$APP_DIR"

if [ "$PULL" -eq 1 ]; then
  log "git pull"
  as_owner git symbolic-ref -q HEAD >/dev/null ||
    die "рабочая копия не на ветке (откат?): соберите её с --no-pull или вернитесь на ветку — git checkout main"
  as_owner git pull --ff-only
fi

REVISION=$(as_owner git rev-parse --short HEAD)
log "Сборка $REVISION"
as_owner nice -n 19 corepack yarn install --immutable
as_owner nice -n 19 corepack yarn build

log "Идущие генерации"
ACTIVE=$(as_root runuser -u "$APP_USER" -- env DATABASE_PATH="$DATABASE_PATH" \
  node --disable-warning=ExperimentalWarning deploy/scripts/active-generations.mjs)
if [ "$ACTIVE" -gt 0 ] && [ "$FORCE" -eq 0 ]; then
  die "идут генерации: $ACTIVE. Рестарт их прервёт, а потраченные кредиты не вернутся. Сборка готова — повторите позже с --no-pull или сейчас с --force"
fi
echo "идёт: $ACTIVE"

log "Статика фронта → $STATIC_DIR"
as_root install -d -m 0755 "$STATIC_DIR"
# Сначала всё, кроме index.html: когда браузер получит новый index.html, его файлы уже на месте
as_root find "$DIST_DIR" -mindepth 1 -maxdepth 1 ! -name index.html -exec cp -R -t "$STATIC_DIR" {} +
as_root install -m 0644 "$DIST_DIR/index.html" "$STATIC_DIR/.index.html.new"
as_root mv -f "$STATIC_DIR/.index.html.new" "$STATIC_DIR/index.html"
# файлы текущей сборки только что перезаписаны, старше срока — только файлы прошлых сборок
as_root find "$STATIC_DIR/assets" -type f -mtime +"$ASSETS_KEEP_DAYS" -delete

# с версии с «Настройками» production без своего ключа шифрования не стартует — добавляем, если файл старый
BACKEND_ENV=/etc/ai-photo-studio/backend.env
if ! as_root grep -q '^SETTINGS_ENCRYPTION_KEY=' "$BACKEND_ENV"; then
  log "Ключ шифрования настроек → $BACKEND_ENV"
  printf '\n# Ключ шифрования ключей из «Настроек» (Comfy, Яндекс Диск). Сменили или потеряли — ключи введите на сайте заново\nSETTINGS_ENCRYPTION_KEY=%s\n' \
    "$(openssl rand -base64 48)" | as_root tee -a "$BACKEND_ENV" >/dev/null
fi

log "Рестарт бэкенда"
as_root systemctl restart "$SERVICE"
for ((second = 0; second < STARTUP_TIMEOUT_S; second++)); do
  if ss -Hltn "sport = :$BACKEND_PORT" | grep -q .; then
    log "Готово: работает $REVISION"
    exit 0
  fi
  sleep 1
done

as_root journalctl -u "$SERVICE" -n 40 --no-pager >&2
die "бэкенд не начал слушать порт $BACKEND_PORT за $STARTUP_TIMEOUT_S с — журнал выше"
