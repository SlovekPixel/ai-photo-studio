import type { Request } from 'express';
import type { SessionType } from '~/core/auth/domain/types/session.type';

/** Запрос после AccessAuthGuard: на защищённых роутах сессия гарантированно есть. */
export interface AuthenticatedRequest extends Request {
  authSession?: SessionType;
}
