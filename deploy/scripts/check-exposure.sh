#!/usr/bin/env bash
# Что сервер принимает снаружи. Норма: наружу — только SSH, 80 и 443; бэкенд (5500) и Redis (6379) — на 127.0.0.1,
# Redis без пароля не отвечает, UFW включён. Выход с кодом 1, если что-то не так.
#
#   sudo bash deploy/scripts/check-exposure.sh
#
# С другой машины то же видно через nmap: nmap -Pn -p- <адрес сервера> — открыты только SSH, 80 и 443.
set -Eeuo pipefail

[ "$(id -u)" -eq 0 ] || {
  echo "нужен root: sudo bash deploy/scripts/check-exposure.sh" >&2
  exit 1
}

problems=0
problem() {
  printf '  \033[31mПРОБЛЕМА\033[0m %s\n' "$*"
  problems=$((problems + 1))
}
ok() { printf '  ok       %s\n' "$*"; }

# порты SSH — как в install.sh: из конфига sshd и из ssh.socket (Ubuntu 24.04+)
ssh_ports=$({
  sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }'
  systemctl show -p Listen --value ssh.socket 2>/dev/null | awk '{ n = split($1, a, ":"); print a[n] }'
} | sort -un | tr '\n' ' ' || true)
allowed=" 80 443 ${ssh_ports:-22 }"

is_loopback() {
  case "$1" in
    127.* | '[::1]' | '[::ffff:127.'* | *%lo) return 0 ;;
    *) return 1 ;;
  esac
}

echo "TCP-порты, открытые не только на loopback (разрешены:${allowed% }):"
while read -r address process; do
  host=${address%:*}
  port=${address##*:}
  is_loopback "$host" && continue
  if [[ "$allowed " == *" $port "* ]]; then ok "$address ${process:-}"; else problem "$address ${process:-}"; fi
done < <(ss -Hltnp | awk '{ print $4, (match($6, /"[^"]+"/) ? substr($6, RSTART + 1, RLENGTH - 2) : "") }')

echo "Бэкенд и Redis — только на loopback:"
for port in 5500 6379; do
  listeners=$(ss -Hltn "sport = :$port" | awk '{ print $4 }' | tr '\n' ' ')
  if [ -z "$listeners" ]; then
    echo "  —        :$port никто не слушает"
    continue
  fi
  for address in $listeners; do
    if is_loopback "${address%:*}"; then ok "$address"; else problem "$address — слушает не только loopback"; fi
  done
done

# PING без пароля: Redis должен ответить NOAUTH
redis_ping_without_password() {
  exec 3<>/dev/tcp/127.0.0.1/6379 || return 1
  printf 'PING\r\n' >&3
  local line=""
  read -r -t 3 line <&3 || true
  exec 3>&-
  printf '%s' "${line%$'\r'}"
}
echo "Redis без пароля:"
reply=$(redis_ping_without_password 2>/dev/null) || reply=""
case "$reply" in
  -NOAUTH*) ok "отказ: $reply" ;;
  "") echo "  —        Redis не отвечает на 127.0.0.1:6379" ;;
  *) problem "ответил без пароля: $reply" ;;
esac

echo "Файрвол:"
if ufw status | grep -q '^Status: active'; then
  ok "UFW включён"
  ufw status | sed -n '/^--/,$p' | sed '1d; /^$/d; s/^/           /'
else
  problem "UFW выключен: sudo bash deploy/scripts/install.sh ... его включает"
fi

if [ "$problems" -gt 0 ]; then
  printf '\nНайдено проблем: %s\n' "$problems"
  exit 1
fi
printf '\nНаружу открыто только разрешённое\n'
