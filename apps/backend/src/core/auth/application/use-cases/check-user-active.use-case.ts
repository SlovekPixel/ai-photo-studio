import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import {
  AUTH_PROVIDER_PORT,
  type IAuthProviderPort,
} from '~/core/auth/application/ports/auth-provider.port';

/**
 * Не заблокирован и не удалён ли пользователь прямо сейчас. Сессию guard проверил в начале запроса,
 * а администратор мог заблокировать пользователя, пока запрос шёл. Нужен modules/generations.
 */
@Injectable()
export class CheckUserActiveUseCase {
  constructor(
    @Inject(AUTH_PROVIDER_PORT)
    private readonly authProvider: IAuthProviderPort,
  ) {}

  execute(user: AuthUserType): Promise<boolean> {
    return this.authProvider.isActive(user);
  }
}
