import { Injectable, Logger, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import type { LogMetaType } from '~/core/logger/domain/types/log-meta.type';
import { getLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import { getClientIp } from '~/shared/http/get-client-ip';
import { getSafeRequestPath } from '~/shared/http/get-safe-request-path';

/**
 * Журнал HTTP-запросов: ошибки и заметные действия — те, что обработчик подписал setLogComment
 * (вход, блокировка, запуск генерации). Обычные успешные запросы — списки, статусы, пинги, потоки —
 * не пишутся. Middleware, а не interceptor: пишет по событию `finish`, поэтому видит и запросы,
 * отклонённые guard'ами (401, 403, 429).
 */
@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(request: Request, response: Response, next: NextFunction): void {
    const startedAt = performance.now();

    response.once('finish', () => {
      const { statusCode } = response;
      // ошибки пишутся всегда, успешный ответ — только если это подписанное действие
      if (statusCode < 400 && !getLogComment(response)) return;

      const durationMs = Math.round(performance.now() - startedAt);
      const path = getSafeRequestPath(request);

      const meta: LogMetaType = {
        method: request.method,
        path,
        statusCode,
        ip: getClientIp(request),
        durationMs,
        comment: getLogComment(response),
      };
      const message = `${request.method} ${path} ${statusCode} ${durationMs}ms`;

      if (statusCode >= 500) this.logger.error(message, meta);
      else if (statusCode >= 400) this.logger.warn(message, meta);
      else this.logger.log(message, meta);
    });

    next();
  }
}
