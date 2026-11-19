#!/usr/bin/env bash
# Настройка Ubuntu-сервера под AI Photo Studio: пакеты, пользователь сервиса, секреты, Redis в Docker,
# systemd, nginx с сертификатом Let's Encrypt и файрвол. Подробности — deploy/README.md.
#
#   sudo bash deploy/scripts/install.sh --domain studio.example.com --email admin@example.com [--ssh-port 22]
#   sudo bash deploy/scripts/install.sh --no-web    80 и 443 уже занимает свой прокси: без nginx, сертификата и файрвола
#
# Повторный запуск безопасен: секреты не перезаписываются, конфиги nginx, systemd и Redis обновляются из репозитория.
set -Eeuo pipefail

APP_DIR=/opt/ai-photo-studio
APP_USER=ai-photo-studio
SERVICE=ai-photo-studio-backend
CONFIG_DIR=/etc/ai-photo-studio
STATIC_DIR=/var/www/ai-photo-studio
ACME_DIR=/var/www/letsencrypt
NGINX_CONF=/etc/nginx/conf.d/ai-photo-studio.conf
REDIS_COMPOSE="$APP_DIR/deploy/redis/compose.yml"
MIN_NODE_VERSION=22.13.0
MIN_DOCKER_VERSION=28.0.0
# с этой версии nginx включает HTTP/2 директивой http2, а не параметром listen
NGINX_HTTP2_DIRECTIVE_VERSION=1.25.1

log() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[33mВнимание:\033[0m %s\n' "$*" >&2; }
die() {
  printf '\033[31mОшибка:\033[0m %s\n' "$*" >&2
  exit 1
}
trap 'printf "\033[31mОшибка\033[0m в строке %s: %s\n" "$LINENO" "$BASH_COMMAND" >&2' ERR

# version_ge 1.25.3 1.25.1 — первая версия не меньше второй
version_ge() { printf '%s\n%s\n' "$2" "$1" | sort -V -C; }

# Порты SSH: из конфига sshd, а в Ubuntu 24.04+ sshd запускает сокет systemd — тогда и из ssh.socket
# (sshd -T там падает, пока сам sshd не запущен)
detect_ssh_ports() {
  {
    sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }'
    systemctl show -p Listen --value ssh.socket 2>/dev/null | awk '{ n = split($1, a, ":"); print a[n] }'
  } | sort -un | tr '\n' ' ' || true
}

# render <шаблон> <файл> <режим> <выражения sed...> — файл заменяется целиком, а не дописывается на месте
render() {
  local template=$1 target=$2 mode=$3
  shift 3
  sed "$@" "$template" >"$target.new"
  chmod "$mode" "$target.new"
  mv -f "$target.new" "$target"
}

# Конфиг nginx ставится, только если nginx -t его принял; иначе возвращается прежний
install_nginx_conf() {
  local template=$1
  [ -f "$NGINX_CONF" ] && cp -p "$NGINX_CONF" "$NGINX_CONF.bak"
  render "$template" "$NGINX_CONF" 0644 "${NGINX_SED[@]}"
  if ! nginx -t -q; then
    if [ -f "$NGINX_CONF.bak" ]; then mv -f "$NGINX_CONF.bak" "$NGINX_CONF"; else rm -f "$NGINX_CONF"; fi
    die "nginx не принял конфиг из $template — прежний возвращён"
  fi
  rm -f "$NGINX_CONF.bak"
  systemctl reload nginx
}

DOMAIN=""
EMAIL=""
SSH_PORTS=""
WEB=1
while [ $# -gt 0 ]; do
  case "$1" in
    --no-web)
      WEB=0
      shift
      ;;
    --domain | --email | --ssh-port)
      [ $# -ge 2 ] || die "$1 без значения"
      case "$1" in
        --domain) DOMAIN=${2,,} ;;
        --email) EMAIL=$2 ;;
        --ssh-port) SSH_PORTS="$SSH_PORTS $2" ;;
      esac
      shift 2
      ;;
    -h | --help)
      sed -n '2,8s/^# \{0,1\}//p' "$0"
      exit 0
      ;;
    *) die "неизвестный аргумент: $1 (--help — справка)" ;;
  esac
done

# ---------------------------------------------------------------------------------------------------------
log "Проверки"

[ "$(id -u)" -eq 0 ] || die "нужен root: sudo bash deploy/scripts/install.sh --domain ..."
# shellcheck source=/dev/null
. /etc/os-release
[ "${ID:-}" = ubuntu ] || die "скрипт рассчитан на Ubuntu, а здесь ${PRETTY_NAME:-неизвестная ОС}"

[ "$WEB" -eq 0 ] || [ -n "$DOMAIN" ] ||
  die "укажите домен: --domain studio.example.com (его A-запись должна указывать на этот сервер) — или --no-web, если 80 и 443 занимает свой прокси"
# Только буквы, цифры, дефисы и точки: домен подставляется в конфиг nginx и в пути сертификата
[ -z "$DOMAIN" ] || [[ $DOMAIN =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$ ]] ||
  die "«$DOMAIN» не похож на доменное имя вида studio.example.com"
[ -z "$EMAIL" ] || [[ $EMAIL =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || die "«$EMAIL» не похож на e-mail"
for port in $SSH_PORTS; do
  [[ $port =~ ^[0-9]{1,5}$ ]] && [ "$port" -le 65535 ] || die "--ssh-port: «$port» — не номер порта"
done

REPO_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)
[ "$REPO_DIR" = "$APP_DIR" ] ||
  die "репозиторий должен лежать в $APP_DIR (сейчас — $REPO_DIR): этот путь записан в unit-файлах и конфиге nginx"
REPO_OWNER=$(stat -c %U "$APP_DIR")
[ "$REPO_OWNER" != root ] ||
  die "владелец $APP_DIR — root. Сборка (yarn install) выполняет скрипты npm-пакетов, её запускают от обычного пользователя: sudo chown -R <пользователь>: $APP_DIR"

NODE_BIN=$(command -v node) ||
  die "нет Node.js ≥ $MIN_NODE_VERSION. Поставьте системный, например Node 24 LTS из NodeSource: https://github.com/nodesource/distributions"
case "$NODE_BIN" in
  /home/* | /root/*) die "node — в домашней папке ($NODE_BIN, nvm?): сервис её не видит (ProtectHome). Поставьте Node в систему" ;;
  /snap/*) die "node из snap ($NODE_BIN) не запускается в песочнице systemd. Поставьте Node из NodeSource" ;;
esac
NODE_VERSION=$("$NODE_BIN" -p 'process.versions.node')
version_ge "$NODE_VERSION" "$MIN_NODE_VERSION" || die "Node $NODE_VERSION, а нужен ≥ $MIN_NODE_VERSION (встроенный node:sqlite)"
command -v corepack >/dev/null || die "нет corepack (в поставке Node 25+ его нет): sudo npm install -g corepack"

command -v docker >/dev/null ||
  die "нет Docker. Поставьте Docker Engine ≥ $MIN_DOCKER_VERSION с плагином compose: https://docs.docker.com/engine/install/ubuntu/"
docker compose version >/dev/null 2>&1 || die "нет docker compose — поставьте пакет docker-compose-plugin"
DOCKER_VERSION=$(docker version --format '{{.Server.Version}}') || die "Docker не отвечает: systemctl status docker"
version_ge "$DOCKER_VERSION" "$MIN_DOCKER_VERSION" ||
  warn "Docker $DOCKER_VERSION: до 28.0 порт, опубликованный на 127.0.0.1, достижим для соседей по сети. Redis закрыт паролем, но Docker лучше обновить"
systemctl enable --now docker >/dev/null 2>&1 || warn "не удалось включить автозапуск Docker: systemctl enable docker"

echo "Ubuntu ${VERSION_ID:-?}, Node $NODE_VERSION ($NODE_BIN), Docker $DOCKER_VERSION, репозиторий — $REPO_OWNER"

# ---------------------------------------------------------------------------------------------------------
if [ "$WEB" -eq 1 ]; then
  log "Пакеты: nginx, certbot, ufw"

  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -y -q nginx certbot ufw
  NGINX_VERSION=$(nginx -v 2>&1 | sed -n 's|^nginx version: nginx/\([0-9.]*\).*|\1|p')
fi

# ---------------------------------------------------------------------------------------------------------
log "Пользователь сервиса $APP_USER"

if id -u "$APP_USER" >/dev/null 2>&1; then
  echo "уже есть"
else
  useradd --system --user-group --home-dir "/var/lib/$APP_USER" --no-create-home --shell /usr/sbin/nologin "$APP_USER"
  echo "создан: без пароля и без shell"
fi

# ---------------------------------------------------------------------------------------------------------
log "Настройки и секреты — $CONFIG_DIR (только root)"

install -d -m 0700 -o root -g root "$CONFIG_DIR"

REDIS_CONF="$CONFIG_DIR/redis.conf"
REDIS_PASSWORD=""
OLD_REDIS_CONF_SUM=""
if [ -f "$REDIS_CONF" ]; then
  REDIS_PASSWORD=$(sed -n 's/^requirepass //p' "$REDIS_CONF")
  OLD_REDIS_CONF_SUM=$(sha256sum <"$REDIS_CONF")
fi
[ -n "$REDIS_PASSWORD" ] || REDIS_PASSWORD=$(openssl rand -hex 32)
# 0644 внутри папки 0700: на хосте файл читает только root, в контейнере — пользователь redis
render "$APP_DIR/deploy/redis/redis.conf" "$REDIS_CONF" 0644 -e "s/__REDIS_PASSWORD__/$REDIS_PASSWORD/"

BACKEND_ENV="$CONFIG_DIR/backend.env"
BACKEND_ENV_CREATED=0
# ключ Comfy и токен Яндекс Диска задаются на сайте в «Настройках» и хранятся в БД зашифрованными этим ключом
SETTINGS_KEY_COMMENT='# Ключ шифрования ключей из «Настроек» (Comfy, Яндекс Диск). Сменили или потеряли — ключи введите на сайте заново'
if [ ! -f "$BACKEND_ENV" ]; then
  (
    umask 077
    cat >"$BACKEND_ENV" <<EOF
# AI Photo Studio — настройки бэкенда в production. Создан deploy/scripts/install.sh $(date -I).
# Правка: sudoedit $BACKEND_ENV, затем sudo systemctl restart $SERVICE.
# Все переменные и значения по умолчанию — README.md, «Переменные окружения».
# Адрес, порт и путь к базе заданы в unit-файле: deploy/systemd/$SERVICE.service

# Администратор. Пароль сгенерирован, сменить можно здесь же
ADMIN_LOGIN=admin
ADMIN_PASSWORD=$(openssl rand -hex 12)

# Секреты JWT заданы явно — вход переживает рестарт и деплой. Смена обрывает все сессии
JWT_ACCESS_SECRET=$(openssl rand -base64 48)
JWT_REFRESH_SECRET=$(openssl rand -base64 48)

$SETTINGS_KEY_COMMENT
SETTINGS_ENCRYPTION_KEY=$(openssl rand -base64 48)

# Redis в Docker (deploy/redis/compose.yml), пароль — из $REDIS_CONF
REDIS_URL=redis://:$REDIS_PASSWORD@127.0.0.1:6379

# S3 Selectel — фото галереи. Бакет приватный и отдельный для production
STORAGE_S3_ENDPOINT=https://s3.ru-1.storage.selcloud.ru
STORAGE_S3_REGION=ru-1
STORAGE_S3_BUCKET=
STORAGE_S3_ACCESS_KEY_ID=
STORAGE_S3_SECRET_ACCESS_KEY=

# Swagger в production не нужен: /api/docs открыт без входа
ENABLE_SWAGGER=false

# Команда за одним IP (офис, NAT): 3 ошибки входа блокируют на 10 минут весь IP — при необходимости поднимите
# AUTH_MAX_FAILURES=10
EOF
  )
  BACKEND_ENV_CREATED=1
  echo "создан $BACKEND_ENV: пароль администратора и секреты сгенерированы, ключи S3 — пустые"
else
  if ! grep -q "^REDIS_URL=redis://:$REDIS_PASSWORD@" "$BACKEND_ENV"; then
    warn "REDIS_URL в $BACKEND_ENV не совпадает с паролем из $REDIS_CONF — бэкенд не подключится к Redis"
  fi
  # файл от прежней версии: без этого ключа production не запустится
  if ! grep -q '^SETTINGS_ENCRYPTION_KEY=' "$BACKEND_ENV"; then
    printf '\n%s\nSETTINGS_ENCRYPTION_KEY=%s\n' "$SETTINGS_KEY_COMMENT" "$(openssl rand -base64 48)" >>"$BACKEND_ENV"
    echo "в $BACKEND_ENV добавлен SETTINGS_ENCRYPTION_KEY"
  else
    echo "$BACKEND_ENV уже есть — не трогаю"
  fi
fi

# ---------------------------------------------------------------------------------------------------------
log "Redis в Docker (127.0.0.1:6379, с паролем)"

docker compose -f "$REDIS_COMPOSE" up -d --quiet-pull
if [ -n "$OLD_REDIS_CONF_SUM" ] && [ "$OLD_REDIS_CONF_SUM" != "$(sha256sum <"$REDIS_CONF")" ]; then
  echo "redis.conf изменился — перезапуск"
  docker compose -f "$REDIS_COMPOSE" restart redis
fi

# пароль — через окружение, а не аргументом: аргументы команд видны всем пользователям сервера в ps
redis_ping() {
  REDISCLI_AUTH="$REDIS_PASSWORD" docker compose -f "$REDIS_COMPOSE" exec -T -e REDISCLI_AUTH redis redis-cli ping 2>/dev/null || true
}
for _ in $(seq 1 30); do
  [ "$(redis_ping)" = PONG ] && break
  sleep 1
done
[ "$(redis_ping)" = PONG ] || die "Redis не отвечает: sudo docker compose -f $REDIS_COMPOSE logs redis"
echo "Redis отвечает"

# ---------------------------------------------------------------------------------------------------------
log "systemd: бэкенд и ежедневный снимок базы"

for unit in "$SERVICE.service" ai-photo-studio-backup.service ai-photo-studio-backup.timer; do
  # копия, а не ссылка в репозиторий: unit выполняет root-овый systemd, менять его может только root
  render "$APP_DIR/deploy/systemd/$unit" "/etc/systemd/system/$unit" 0644 -e "s|__NODE__|$NODE_BIN|g"
done
systemctl daemon-reload
systemctl enable "$SERVICE" ai-photo-studio-backup.timer >/dev/null 2>&1
systemctl start ai-photo-studio-backup.timer

BACKEND_BUILT=0
if [ -f "$APP_DIR/apps/backend/dist/main.js" ]; then
  BACKEND_BUILT=1
  systemctl restart "$SERVICE"
  echo "бэкенд перезапущен"
else
  echo "бэкенд ещё не собран — запустится при первом deploy.sh"
fi

if [ "$WEB" -eq 0 ]; then
  log "Готово — без nginx, сертификата и файрвола (--no-web)"
  echo "1. Настройки бэкенда: sudoedit $BACKEND_ENV"
  echo "2. Свой прокси: /api/ → бэкенд на порту 5500, остальное — статика из $STATIC_DIR, неизвестные пути — index.html."
  echo "   Прокси в Docker: в $BACKEND_ENV задайте BACKEND_HOST и TRUST_PROXY — deploy/README.md, «Если 80 и 443 уже заняты»"
  echo "3. Сборка и запуск: bash deploy/scripts/deploy.sh"
  exit 0
fi

# ---------------------------------------------------------------------------------------------------------
log "Файрвол: снаружи — только SSH, 80 и 443"

if [ -z "$SSH_PORTS" ]; then
  SSH_PORTS=$(detect_ssh_ports)
  [ -n "${SSH_PORTS// /}" ] || {
    SSH_PORTS=22
    warn "порт SSH не определился — открываю 22. Другой порт — передайте --ssh-port"
  }
fi
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
for port in $SSH_PORTS; do
  # limit: больше 6 подключений за 30 секунд с одного IP — отказ (перебор паролей SSH)
  ufw limit "$port/tcp" comment 'ai-photo-studio: ssh' >/dev/null
done
ufw allow 80/tcp comment 'ai-photo-studio: http (acme, redirect)' >/dev/null
ufw allow 443/tcp comment 'ai-photo-studio: https' >/dev/null
ufw --force enable >/dev/null
echo "SSH — порт(ы) ${SSH_PORTS% }: не закрывайте текущую сессию, пока не проверите вход в новой"

# ---------------------------------------------------------------------------------------------------------
log "nginx и сертификат Let's Encrypt для $DOMAIN"

NGINX_SED=(-e "s/__DOMAIN__/$DOMAIN/g")
if version_ge "$NGINX_VERSION" "$NGINX_HTTP2_DIRECTIVE_VERSION"; then
  NGINX_SED+=(-e 's/^\( *listen .*443 ssl\) http2;/\1;/' -e 's/^\( *\)# http2 on;$/\1http2 on;/')
fi

install -d -m 0755 "$STATIC_DIR" "$ACME_DIR"
# сайт-заглушка пакета слушает 80 как default_server — он не нужен
rm -f /etc/nginx/sites-enabled/default
install -m 0644 "$APP_DIR"/deploy/nginx/snippets/ai-photo-studio-*.conf /etc/nginx/snippets/
systemctl enable --now nginx >/dev/null 2>&1

if [ ! -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
  [ -n "$EMAIL" ] || die "для первого сертификата нужен --email: на него Let's Encrypt пишет о проблемах с продлением"
  install_nginx_conf "$APP_DIR/deploy/nginx/ai-photo-studio-bootstrap.conf"
  certbot certonly --webroot --webroot-path "$ACME_DIR" --domain "$DOMAIN" --email "$EMAIL" \
    --agree-tos --no-eff-email --non-interactive
fi
# продлевает certbot.timer из пакета; после нового сертификата nginx перечитывает его
install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nsystemctl reload nginx\n' >/etc/letsencrypt/renewal-hooks/deploy/ai-photo-studio-nginx-reload
chmod 0755 /etc/letsencrypt/renewal-hooks/deploy/ai-photo-studio-nginx-reload

install_nginx_conf "$APP_DIR/deploy/nginx/ai-photo-studio.conf"
# reload асинхронный: мастер nginx открывает новые порты чуть позже
for _ in $(seq 1 10); do
  ss -Hltn 'sport = :443' | grep -q . && break
  sleep 1
done
echo "nginx $NGINX_VERSION: https://$DOMAIN"

# ---------------------------------------------------------------------------------------------------------
log "Проверка: что сервер принимает снаружи"

bash "$APP_DIR/deploy/scripts/check-exposure.sh" || warn "есть замечания — см. выше"

log "Готово"
if [ "$BACKEND_ENV_CREATED" -eq 1 ]; then
  echo "1. Ключи S3: sudoedit $BACKEND_ENV; ключ Comfy и токен Яндекс Диска — на сайте, «Настройки»"
else
  echo "1. Настройки бэкенда: sudoedit $BACKEND_ENV"
fi
if [ "$BACKEND_BUILT" -eq 1 ]; then
  echo "2. После правки настроек: sudo systemctl restart $SERVICE"
else
  echo "2. Сборка и запуск — от $REPO_OWNER: cd $APP_DIR && bash deploy/scripts/deploy.sh"
fi
echo "3. Вход: https://$DOMAIN, логин и пароль администратора — ADMIN_LOGIN и ADMIN_PASSWORD в $BACKEND_ENV"
