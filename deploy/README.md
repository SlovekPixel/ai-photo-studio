# Деплой на Ubuntu

Production на одном сервере Ubuntu. Из интернета виден только nginx, бэкенд работает сервисом systemd, Redis — в Docker. Фронт — статика: её отдаёт nginx, своего процесса у фронта нет. Сценарий проверен на Ubuntu 24.04 с nginx 1.24, Docker 29 и Node 24.

```
интернет ──► UFW: открыты только SSH, 80, 443
               │
               ▼
             nginx (apt, systemd) — TLS Let's Encrypt, защитные заголовки, лимит входа
               ├── /      → /var/www/ai-photo-studio   статика фронта
               └── /api/  → 127.0.0.1:5500             бэкенд: systemd-сервис ai-photo-studio-backend
                                ├── 127.0.0.1:6379      Redis в Docker, с паролем
                                ├── /var/lib/ai-photo-studio   SQLite и её снимки
                                └── наружу — только https: S3 Selectel, Comfy Cloud, Яндекс Диск
```

nginx стоит из apt, а не в Docker. Бэкенд верит `X-Forwarded-For` только от loopback (`TRUST_PROXY=loopback`) и по этому адресу блокирует перебор паролей. Из Docker-сети nginx пришёл бы с адреса шлюза, и три ошибки входа заблокировали бы сразу всех. Кроме того, так проще настраивается certbot.

## Что где лежит

| Путь | Что | Доступ |
|---|---|---|
| `/opt/ai-photo-studio` | рабочая копия git, здесь же сборка | владелец — ваш пользователь; сервис только читает |
| `/etc/ai-photo-studio/backend.env` | секреты и ключи бэкенда | только root (600): systemd читает его до запуска, процессу файл недоступен |
| `/etc/ai-photo-studio/redis.conf` | пароль и настройки Redis | папка — только root (700) |
| `/var/lib/ai-photo-studio/` | база SQLite, снимки в `backups/` | пользователь `ai-photo-studio` (700) |
| `/var/www/ai-photo-studio/` | статика фронта | root, nginx читает |
| `/etc/nginx/conf.d/ai-photo-studio.conf`, `/etc/nginx/snippets/ai-photo-studio-*.conf` | nginx | копии из [nginx/](nginx/) |
| `/etc/systemd/system/ai-photo-studio-*` | бэкенд, снимок базы и таймер | копии из [systemd/](systemd/) |
| `/var/log/nginx/ai-photo-studio.*.log` | журнал nginx: без query и без токенов приглашений | root, группа adm |
| `journalctl -u ai-photo-studio-backend` | консоль бэкенда | |

## Что нужно заранее

- **Ubuntu 24.04 LTS** или новее, вход по SSH-ключу — от root или от пользователя с sudo.
- **Домен**: A-запись (и AAAA, если у сервера есть IPv6) указывает на сервер. Порт 80 должен быть открыт из интернета: по нему Let's Encrypt проверяет домен при выдаче и продлении сертификата.
- **Node.js ≥ 22.13, установленный в систему**: Node 24 LTS из [NodeSource](https://github.com/nodesource/distributions). Node через nvm или snap не подойдёт: сервис не видит домашние папки.
- **Docker Engine ≥ 28** с плагином compose: [docs.docker.com](https://docs.docker.com/engine/install/ubuntu/) или пакеты `docker.io` и `docker-compose-v2` из Ubuntu. В версиях до 28 порт, опубликованный на `127.0.0.1`, достижим для соседей по сети.
- **Доступ сервера к репозиторию.** Для приватного — deploy key только на чтение.
- **Отдельный приватный бакет S3** в Selectel для production и ключи сервисного пользователя с доступом только к нему. **Ключ Comfy Cloud** и, для выгрузки, **токен Яндекс Диска** — их администратор вводит на сайте, в «Настройках».
- **Firewall у провайдера**, если он есть: тоже только SSH, 80 и 443.

## Первый запуск

```bash
# 1. Код — в /opt, владелец — вы, а не root
sudo install -d -o "$USER" -g "$USER" /opt/ai-photo-studio
git clone <адрес репозитория> /opt/ai-photo-studio
cd /opt/ai-photo-studio

# 2. Сервер: пакеты, пользователь сервиса, секреты, Redis, systemd, файрвол, nginx и сертификат
sudo bash deploy/scripts/install.sh --domain studio.example.com --email admin@example.com

# 3. Ключи S3 (ключ Comfy и токен Яндекс Диска — потом на сайте, «Настройки»)
sudoedit /etc/ai-photo-studio/backend.env

# 4. Сборка и запуск
bash deploy/scripts/deploy.sh
```

Откройте `https://<домен>`. Логин — `admin`, пароль: `sudo grep ADMIN_PASSWORD /etc/ai-photo-studio/backend.env`.

Если входите на сервер как root, коду и сборке нужен свой пользователь без прав — вместо шага 1:

```bash
useradd --system --create-home --home-dir /var/lib/ai-photo-studio-build --shell /usr/sbin/nologin ai-photo-studio-build
install -d -o ai-photo-studio-build -g ai-photo-studio-build /opt/ai-photo-studio
runuser -u ai-photo-studio-build -- git clone <адрес репозитория> /opt/ai-photo-studio
```

Остальные шаги те же, только без `sudo`: `deploy.sh` от root сам запускает сборку от этого пользователя.

Что делает [install.sh](scripts/install.sh):

- проверяет Node, Docker и где лежит репозиторий;
- ставит nginx, certbot и ufw;
- создаёт системного пользователя `ai-photo-studio` без пароля и без shell;
- генерирует пароль администратора, секреты JWT, ключ шифрования «Настроек» (`SETTINGS_ENCRYPTION_KEY`) и пароль Redis; в `backend.env` от прежней версии без этого ключа — дописывает его;
- поднимает Redis;
- ставит unit-файлы;
- включает UFW: снаружи остаются SSH, 80 и 443;
- получает сертификат и ставит конфиг nginx;
- в конце запускает [check-exposure.sh](scripts/check-exposure.sh).

Повторный запуск безопасен: секреты сохраняются, а конфиги nginx, systemd и Redis обновляются из репозитория. Порт SSH скрипт определяет сам. Если SSH на нестандартном порту, проверьте вывод или передайте `--ssh-port 2222`, и не закрывайте текущую сессию, пока не войдёте в новой.

## Обновление

```bash
cd /opt/ai-photo-studio && bash deploy/scripts/deploy.sh
```

[deploy.sh](scripts/deploy.sh) запускают от root или от владельца репозитория с sudo. Сборка в обоих случаях идёт от владельца, а не от root: `yarn install` и сборка выполняют код npm-пакетов. По шагам:

1. `git pull`, `yarn install --immutable` и сборка. Приоритет у сборки низкий (`nice`), чтобы работающий бэкенд и соседние сервисы её не замечали. Телеметрия Yarn и Turbo выключена.
2. Проверка идущих генераций: рестарт прерывает их, а потраченные кредиты не вернутся. Если генерации идут, скрипт останавливается. Позже повторите с `--no-pull`, сборка уже готова. Прервать генерации сразу — `--force`. Ждущие в очереди переживают рестарт, их скрипт не считает.
3. Статика копируется в `/var/www/ai-photo-studio`, `index.html` — последним. Вкладкам, открытым до деплоя, файлы прошлых сборок доступны ещё неделю.
4. Если в `backend.env` нет `SETTINGS_ENCRYPTION_KEY` (файл от версии без «Настроек»), скрипт дописывает сгенерированный: без своего ключа production не стартует. Ключ Comfy и токен Яндекс Диска из `backend.env` бэкенд при первом запуске сам перенесёт в «Настройки».
5. Рестарт бэкенда и ожидание, пока он начнёт слушать порт.

Сессии деплой переживают, потому что секреты JWT заданы явно. Пока бэкенд перезапускается (несколько секунд), фронт показывает «Сервер недоступен — возможно, перезапускается после обновления».

`deploy.sh` не трогает конфиги из `deploy/` (nginx, systemd, Redis). Если они изменились, после него запустите ещё раз `sudo bash deploy/scripts/install.sh --domain <домен>`.

**Откат:** `git checkout <коммит> && bash deploy/scripts/deploy.sh --no-pull`, вернуться на ветку — `git checkout main`. Миграции базы идут только вперёд. Если между версиями была миграция, откатывать нужно вместе со снимком базы (см. ниже).

## Если 80 и 443 уже заняты

Если на сервере уже работает свой прокси (например, nginx в Docker с другими сайтами), ставьте с `--no-web`. Скрипт пропустит nginx, сертификат и UFW, остальное сделает так же:

```bash
sudo bash deploy/scripts/install.sh --no-web
```

Что должен делать ваш прокси (образец — `server` для 443 в [ai-photo-studio.conf](nginx/ai-photo-studio.conf)):

- `/api/` — на бэкенд, порт 5500, с настройками из [ai-photo-studio-proxy.conf](nginx/snippets/ai-photo-studio-proxy.conf). Главное в них — `X-Forwarded-For $remote_addr`.
- Остальное — статика из `/var/www/ai-photo-studio`, неизвестные пути — на `index.html`, с заголовками из [ai-photo-studio-headers.conf](nginx/snippets/ai-photo-studio-headers.conf).
- Запросы до 70 МБ.

Прокси в Docker не видит `127.0.0.1` хоста. Поэтому бэкенд нужно повесить на шлюз сети контейнера прокси и разрешить ему верить `X-Forwarded-For` только из этой сети. В `backend.env`:

```bash
BACKEND_HOST=172.18.0.1     # шлюз сети контейнера прокси: docker network inspect <сеть>
TRUST_PROXY=172.18.0.0/16   # подсеть этой сети
```

Затем `sudo systemctl restart ai-photo-studio-backend`. Бэкенд станет доступен контейнерам на этом сервере, но не из интернета. Статику смонтируйте в контейнер прокси только на чтение.

## Управление

| Что | Команда |
|---|---|
| Состояние и журнал бэкенда | `systemctl status ai-photo-studio-backend`, `journalctl -u ai-photo-studio-backend -f` |
| Применить правку `backend.env` | `sudo systemctl restart ai-photo-studio-backend` |
| Redis | `sudo docker compose -f deploy/redis/compose.yml ps` (или `logs`, `restart`) |
| Обновить образ Redis (раз в месяц) | `sudo docker compose -f deploy/redis/compose.yml pull && sudo docker compose -f deploy/redis/compose.yml up -d` |
| nginx | `sudo nginx -t && sudo systemctl reload nginx`, журналы — `/var/log/nginx/ai-photo-studio.*.log` |
| Сертификат | продлевает `certbot.timer`, после продления nginx перечитывает его сам; проверка — `sudo certbot renew --dry-run` |
| Что открыто наружу | `sudo bash deploy/scripts/check-exposure.sh`; с другой машины — `nmap -Pn -p- <IP сервера>` |

Бэкенд после падения поднимается через 5 секунд и без предела попыток (`Restart=always`). Redis поднимает Docker (`restart: unless-stopped`). Все три сервиса включены в автозапуск.

## Бэкап и восстановление

- Каждую ночь (около 04:00) снимается снимок SQLite в `/var/lib/ai-photo-studio/backups/`, хранятся последние 14. Снять вручную: `sudo systemctl start ai-photo-studio-backup`.
- **Снимки лежат на том же диске**: от поломки базы и ошибочного удаления они спасают, от потери сервера — нет. Копируйте их на другую машину или в отдельное хранилище.
- В базе — опись наборов, а сами фото и результаты — в S3. Восстанавливаются они вместе: снимок базы описывает файлы бакета на момент снимка.
- Redis бэкапить не нужно: там сессии, приглашения и очередь, а AOF в томе Docker переживает рестарт.

Восстановление из снимка:

```bash
sudo systemctl stop ai-photo-studio-backend
cd /var/lib/ai-photo-studio
sudo -u ai-photo-studio rm -f ai-photo-studio.sqlite-wal ai-photo-studio.sqlite-shm
sudo -u ai-photo-studio cp backups/ai-photo-studio-<дата>.sqlite ai-photo-studio.sqlite
sudo systemctl start ai-photo-studio-backend
```

## Безопасность

Что уже настроено:

- **Сеть.** Снаружи открыты только SSH (с лимитом подключений), 80 и 443. Бэкенд и Redis слушают `127.0.0.1`. Запросы на чужой домен и по голому IP nginx обрывает без ответа, даже без TLS-рукопожатия.
- **TLS.** Версии 1.2 и 1.3, только AEAD-шифры с forward secrecy, HSTS, редирект с http.
- **Заголовки.** CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP на статике; API ставит свои через helmet. Версия nginx не раскрывается.
- **Адрес клиента.** Присланный `X-Forwarded-For` nginx заменяет своим, поэтому подделать IP, чтобы обойти блокировку перебора паролей, нельзя. Вход и регистрация дополнительно ограничены в nginx: 10 в минуту с IP, и этот счётчик не сбрасывается рестартом бэкенда.
- **API без сжатия.** В ответах токены, а сжатие рядом с секретами открывает атаки вида BREACH. Статика сжимается.
- **Журнал nginx.** Query строки не пишется (пропуск на архив `?ticket=`), токен ссылки-приглашения скрыт.
- **Бэкенд.** Работает от системного пользователя без shell. Свой код он только читает, `backend.env` прочитать не может. Песочница systemd: система только на чтение, без capabilities, фильтр системных вызовов, оценка `systemd-analyze security` — 1.4 (OK).
- **Redis.** Пароль, процесс без root, файловая система только на чтение, без capabilities, `no-new-privileges`. Пароль не виден ни в `docker inspect`, ни в `ps`.
- **Секреты.** Генерируются при установке. Unit-файлы и конфиги — копии, а не ссылки в репозиторий: менять то, что запускает root, может только root.
- **Сборка.** Идёт не от root; Yarn 4 не запускает build-скрипты зависимостей. Swagger выключен.

Что сделать самому:

- **SSH:** вход только по ключу, без root — `PasswordAuthentication no`, `PermitRootLogin no`. install.sh SSH не настраивает, чтобы случайно не отрезать доступ.
- **Обновления безопасности.** Проверьте, что включён `unattended-upgrades` (в Ubuntu он включён по умолчанию). Образ Redis обновляйте раз в месяц (см. «Управление»).
- **После установки проверьте снаружи:** `nmap -Pn -p- <IP>` с другой машины — должны быть открыты только SSH, 80 и 443.
- **Команда за одним IP** (офис, NAT): 3 ошибки входа блокируют на 10 минут весь IP, а `RATE_LIMIT_MAX` — общий на всех. При необходимости поднимите `AUTH_MAX_FAILURES` и `RATE_LIMIT_MAX` в `backend.env`.
- Снимки базы копируйте за пределы сервера.
