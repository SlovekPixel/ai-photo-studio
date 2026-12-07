#!/usr/bin/env bash
set -Eeuo pipefail

# shellcheck source=deploy/scripts/compose-common.sh
. "$(dirname "${BASH_SOURCE[0]}")/compose-common.sh"

usage() {
  cat <<'HELP'
Установка AI Photo Studio. Нужен Docker Engine с Compose v2.
  sudo bash deploy/scripts/install.sh --domain studio.example.com --email admin@example.com
  sudo bash deploy/scripts/install.sh --ip ПУБЛИЧНЫЙ_IPV4 --email admin@example.com
  sudo bash deploy/scripts/install.sh --no-web [--proxy-cidr АДРЕС_ПРОКСИ]
HELP
}

mode=
host=
email=
proxy_cidr=
while [ $# -gt 0 ]; do
  case "$1" in
    --domain | --ip | --email | --proxy-cidr)
      if [ $# -lt 2 ] || [[ $2 = --* ]]; then die "$1 требует значения"; fi
      case "$1" in
        --domain | --ip)
          [ -z "$mode" ] || die 'Укажите один режим: --domain, --ip или --no-web'
          mode=${1#--}
          host=${2,,}
          ;;
        --email) email=$2 ;;
        --proxy-cidr) proxy_cidr=$2 ;;
      esac
      shift 2 ;;
    --no-web)
      [ -z "$mode" ] || die 'Укажите один режим: --domain, --ip или --no-web'
      mode=proxy
      shift ;;
    -h | --help) usage; exit 0 ;;
    *) die "Неизвестный аргумент: $1" ;;
  esac
done

case "$mode" in
  domain)
    [[ $host =~ ^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$ ]] || die 'Укажите корректный домен'
    ;;
  ip)
    [[ $host =~ ^(0|[1-9][0-9]{0,2})(\.(0|[1-9][0-9]{0,2})){3}$ ]] || die 'Укажите публичный IPv4'
    IFS=. read -r -a octets <<<"$host"
    for octet in "${octets[@]}"; do (( octet <= 255 )) || die 'Укажите публичный IPv4'; done
    ;;
  proxy) [ -z "$email" ] || die '--email применяется с --domain или --ip' ;;
  *) usage; exit 1 ;;
esac
if [ "$mode" != proxy ] && [ ! -s "$state/certs/live/$host/fullchain.pem" ]; then
  [[ $email =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || die 'Для сертификата укажите --email'
fi
if [ -n "$proxy_cidr" ]; then
  [[ "$mode" = proxy && $proxy_cidr =~ ^[0-9a-fA-F.:]+(/[0-9]{1,3})?$ ]] ||
    die '--proxy-cidr принимает один IP или CIDR доверенного прокси и требует --no-web'
fi

check_docker
umask 077
install -d -m 0700 -- "$state"
lock_deployment
if [ -f "$state/target" ]; then
  existing=$(cat "$state/target")
  [ "$existing" = "$(printf '%s\n%s' "$mode" "$host")" ] || die "Режим установки уже задан в $state/target"
fi
printf '%s\n%s\n' "$mode" "$host" >"$state/target"
install -d -m 0755 -- "$state/vhosts" "$state/acme"
install -d -m 0700 -- "$state/certs"
if [ ! -d "$state/data" ]; then
  install -d -o 1000 -g 1000 -m 0700 -- "$state/data"
fi

random_hex() { od -An -v -tx1 -N "$1" /dev/urandom | tr -d '[:space:]'; }
if [ ! -f "$state/backend.env" ]; then
  log 'Создание секретов приложения'
  redis_password=$(random_hex 32)
  admin_password="$(random_hex 16)A7"
  access_secret=$(random_hex 48)
  refresh_secret=$(random_hex 48)
  settings_key=$(random_hex 48)
  sed "s/__REDIS_PASSWORD__/$redis_password/" "$repo/deploy/redis/redis.conf" >"$state/redis.conf.new"
  install -m 0644 "$state/redis.conf.new" "$state/redis.conf"
  rm -f -- "$state/redis.conf.new"
  cat >"$state/backend.env.new" <<EOF
ADMIN_LOGIN=admin
ADMIN_PASSWORD=$admin_password
JWT_ACCESS_SECRET=$access_secret
JWT_REFRESH_SECRET=$refresh_secret
SETTINGS_ENCRYPTION_KEY=$settings_key
REDIS_URL=redis://:$redis_password@redis:6379
ENABLE_SWAGGER=false
EOF
  touch "$state/first-login.pending"
  mv -- "$state/backend.env.new" "$state/backend.env"
fi
[ -s "$state/redis.conf" ] || die "Отсутствует конфигурация Redis в $state"

log 'Сборка образов'
compose build backend web
prepare_running_stack 0

need_certificate=0
if [ "$mode" = proxy ]; then
  if [ ! -f "$state/vhosts/real-ip.conf" ] || [ -n "$proxy_cidr" ]; then
    : >"$state/vhosts/real-ip.conf"
    if [ -n "$proxy_cidr" ]; then
      printf 'set_real_ip_from %s;\nreal_ip_header X-Forwarded-For;\n' "$proxy_cidr" >"$state/vhosts/real-ip.conf"
    fi
  fi
  render_vhost ai-photo-studio-proxy-mode.conf
elif [ -s "$state/certs/live/$host/fullchain.pem" ]; then
  render_vhost ai-photo-studio.conf
else
  need_certificate=1
  render_vhost ai-photo-studio-bootstrap.conf
fi

log 'Запуск Redis, API, Nginx и резервного копирования'
compose up -d --wait --wait-timeout 120 backend web backup
compose exec -T web nginx -t
compose exec -T web nginx -s reload

if [ "$need_certificate" -eq 1 ]; then
  log "Получение сертификата Let's Encrypt для $host"
  identifiers=(--domain "$host")
  if [ "$mode" = ip ]; then identifiers=(--ip-address "$host" --preferred-profile shortlived); fi
  compose run --rm --no-deps --entrypoint certbot certbot certonly --webroot -w /var/www/letsencrypt \
    "${identifiers[@]}" --cert-name "$host" --email "$email" --agree-tos --non-interactive ||
    die "Проверьте DNS (для домена) и доступность TCP 80 для $host"
  render_vhost ai-photo-studio.conf
  if ! compose exec -T web nginx -t; then
    render_vhost ai-photo-studio-bootstrap.conf
    die 'Nginx не принял конфигурацию TLS'
  fi
  compose exec -T web nginx -s reload
fi
if [ "$mode" != proxy ]; then compose up -d certbot; fi

probe_web
if [ "$mode" = proxy ]; then
  log 'Готово. Для своего HTTPS-прокси используйте http://127.0.0.1:8080'
else
  log "Готово. Сайт: https://$host/"
fi
if [ -f "$state/first-login.pending" ]; then
  if [ -t 1 ]; then
    printf 'Логин: admin\nНачальный пароль: %s\n' "$(sed -n 's/^ADMIN_PASSWORD=//p' "$state/backend.env")"
  else
    printf "Начальный пароль: sudo grep '^ADMIN_PASSWORD=' '%s/backend.env'\n" "$state"
  fi
  rm -- "$state/first-login.pending"
fi
echo 'Смените пароль и подключите сервисы в «Настройках».'
