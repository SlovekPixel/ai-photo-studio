import { InternalServerErrorException, type ExecutionContext } from '@nestjs/common';
import type { SessionType } from '~/core/auth/domain/types/session.type';
import type { AuthenticatedRequest } from '~/core/auth/presentation/http/types/authenticated-request.type';

export const getAuthSession = (context: ExecutionContext): SessionType => {
  const { authSession } = context.switchToHttp().getRequest<AuthenticatedRequest>();

  // сюда можно попасть только если декоратор повесили на @Public() эндпоинт
  if (!authSession)
    throw new InternalServerErrorException('Сессия недоступна на публичном эндпоинте');

  return authSession;
};
