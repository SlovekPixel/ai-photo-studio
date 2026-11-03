import { HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Response } from 'express';
import { getAuthSession } from '~/core/auth/presentation/http/decorators/get-auth-session';
import {
  UPLOADS_LIMIT_DETAILS,
  UPLOADS_LIMIT_MESSAGE,
} from '~/core/rate-limit/application/constants/rate-limit';
import { UploadSlotsService } from '~/core/rate-limit/application/services/upload-slots.service';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/**
 * Слот загрузки на время запроса с файлами: без него пачка параллельных запросов одного пользователя
 * держала бы в памяти сотни мегабайт. Guard, а не interceptor: отказ приходит до чтения тела.
 * Сессию кладёт глобальный AccessAuthGuard, он отрабатывает раньше.
 */
@Injectable()
export class UploadSlotGuard implements CanActivate {
  constructor(private readonly slots: UploadSlotsService) {}

  canActivate(context: ExecutionContext): boolean {
    const release = this.slots.tryAcquire(getAuthSession(context).user.id);

    if (!release)
      throw new ErrorWithDetails({
        status: HttpStatus.TOO_MANY_REQUESTS,
        message: UPLOADS_LIMIT_MESSAGE,
        details: UPLOADS_LIMIT_DETAILS,
      });

    const response = context.switchToHttp().getResponse<Response>();
    // слот занят, пока тело в памяти: до конца ответа или обрыва соединения
    response.once('close', release);
    // клиент ушёл ещё до guard'а — второй раз close не придёт
    if (response.closed) release();

    return true;
  }
}
