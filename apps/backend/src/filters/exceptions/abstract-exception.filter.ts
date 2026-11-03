import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ErrorResponseType } from 'types/errors';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';

export type HandledExceptionType = Pick<ErrorResponseType, 'statusCode' | 'message' | 'details'>;

/** Собирает тело ошибки в едином формате. Наследник решает только статус, сообщение и подробности. */
export abstract class AbstractExceptionFilter<T> implements ExceptionFilter<T> {
  protected abstract handle(exception: T): HandledExceptionType;

  catch(exception: T, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const { statusCode, message, details } = this.handle(exception);

    const body: ErrorResponseType = {
      statusCode,
      timestamp: new Date().toISOString(),
      // originalUrl, а не url: роутер Express отрезает от url префикс /api
      path: request.originalUrl,
      message,
      ...(details && { details }),
    };

    // текст ошибки попадает в журнал как комментарий к записи об этом запросе
    setLogComment(response, details ? `${message}: ${details}` : message);
    response.status(statusCode).json(body);
  }
}
