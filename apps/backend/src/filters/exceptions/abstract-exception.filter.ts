import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ErrorResponseType } from 'types/errors';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import { getSafeRequestPath } from '~/shared/http/get-safe-request-path';

export type HandledExceptionType = Pick<ErrorResponseType, 'statusCode' | 'message' | 'details'>;

/** Собирает тело ошибки в едином формате. Наследник решает только статус, сообщение и подробности. */
export abstract class AbstractExceptionFilter<T> implements ExceptionFilter<T> {
  protected abstract handle(exception: T): HandledExceptionType;

  catch(exception: T, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const { statusCode, message: errorMessage, details } = this.handle(exception);
    const path = getSafeRequestPath(request);
    // В сообщении Nest для неизвестного маршрута тоже присутствует исходный URL.
    const message =
      errorMessage === `Cannot ${request.method} ${request.originalUrl}`
        ? `Cannot ${request.method} ${path}`
        : errorMessage;

    const body: ErrorResponseType = {
      statusCode,
      timestamp: new Date().toISOString(),
      path,
      message,
      ...(details && { details }),
    };

    // текст ошибки попадает в журнал как комментарий к записи об этом запросе
    setLogComment(response, details ? `${message}: ${details}` : message);
    response.status(statusCode).json(body);
  }
}
