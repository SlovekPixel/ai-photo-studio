# AI Photo Studio

React + NestJS. Comfy Cloud генерирует изображения, S3 хранит фотографии, Яндекс Диск принимает выгрузки. SQLite хранит данные приложения, Redis — сессии и очередь задач.

## Локальный запуск

```bash
docker compose up -d
corepack yarn install
corepack yarn dev
```

Сайт — `http://127.0.0.1:5000`, вход для разработки — `admin / admin`. Нужны Node.js 22.13+ и Docker Compose.

## Развёртывание на Ubuntu

Указывается собственный домен и емайл

```bash
sudo bash deploy/scripts/install.sh --domain studio.example.com --email admin@example.com
sudo bash deploy/scripts/deploy.sh   # последующие обновления
```

На сервере нужны Git и Docker с плагином Compose. Установщик собирает и запускает контейнеры, настраивает HTTPS и создаёт секреты. Подготовка Ubuntu, первый вход и проверка установки описаны в [инструкции для деплоя](deploy/README.md).
