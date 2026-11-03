import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '~/core/auth/presentation/http/types/authenticated-request.type';

/**
 * Пускает только администратора. Флаг isAdmin выставляет AUTH_PROVIDER_PORT при входе
 * (сейчас — для ника ADMIN_LOGIN), он же уходит на фронт и прячет админские разделы.
 */
@Injectable()
export class IsAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    // сессию кладёт глобальный AccessAuthGuard, он отрабатывает раньше
    const { authSession } = context.switchToHttp().getRequest<AuthenticatedRequest>();

    if (!authSession?.user.isAdmin) throw new ForbiddenException('Доступно только администратору');

    return true;
  }
}
