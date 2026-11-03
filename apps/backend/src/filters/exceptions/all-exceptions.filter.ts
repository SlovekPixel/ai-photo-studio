import { Catch, HttpStatus, Logger } from '@nestjs/common';
import {
  AbstractExceptionFilter,
  type HandledExceptionType,
} from '~/filters/exceptions/abstract-exception.filter';

/** Fallback для всего, что не поймали фильтры конкретнее. Подробности наружу не отдаём, только в лог. */
@Catch()
export class AllExceptionsFilter extends AbstractExceptionFilter<unknown> {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  protected handle(exception: unknown): HandledExceptionType {
    this.logger.error(
      exception instanceof Error ? (exception.stack ?? exception.message) : exception,
    );

    return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Внутренняя ошибка сервера' };
  }
}
