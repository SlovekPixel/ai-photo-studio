import { Injectable } from '@nestjs/common';
import { SessionService } from '~/core/auth/application/services/session.service';

/**
 * Обрывает все сессии пользователя: следующий же запрос с его access-токеном получит 401,
 * а refresh не найдёт сессию. Нужен modules/users при блокировке и удалении.
 */
@Injectable()
export class RevokeUserSessionsUseCase {
  constructor(private readonly sessionService: SessionService) {}

  /** Сколько сессий было оборвано. */
  async execute(userId: string): Promise<number> {
    return this.sessionService.revokeAllForUser(userId);
  }
}
