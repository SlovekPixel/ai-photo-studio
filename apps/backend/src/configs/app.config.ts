import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { LOGGER_PORT, type ILoggerPort } from '~/core/logger/application/ports/logger.port';

export const API_PREFIX = 'api';

const JSON_BODY_LIMIT = '1mb';

/** Общая настройка HTTP-приложения — одна и та же для main.ts и e2e-тестов. */
export const configureApp = (app: NestExpressApplication) => {
  const config = app.get<IValidatedConfigPort>(VALIDATED_CONFIG_PORT);

  // все `new Logger(Context)` пишут через логгер приложения: консоль + журнал в SQLite
  app.useLogger(app.get<ILoggerPort>(LOGGER_PORT));
  // IP клиента за прокси (dev-сервер Vite, nginx) берётся из X-Forwarded-For
  app.set('trust proxy', config.get('TRUST_PROXY'));
  // Без NODE_ENV Express считает себя в разработке и отдаёт стек в HTML-ответе на необработанную ошибку
  if (import.meta.env.PROD) app.set('env', 'production');

  // Защитные заголовки (nosniff, запрет встраивания во frame, HSTS, CSP) и без X-Powered-By
  app.use(helmet());

  app.setGlobalPrefix(API_PREFIX);
  app.use(`/${API_PREFIX}`, (_request: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(cookieParser());
  app.useBodyParser('json', { limit: JSON_BODY_LIMIT });
};
