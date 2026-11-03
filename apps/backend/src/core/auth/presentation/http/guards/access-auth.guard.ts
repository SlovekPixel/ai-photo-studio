import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticateUseCase } from '~/core/auth/application/use-cases/authenticate.use-case';
import { IS_PUBLIC_KEY } from '~/core/auth/presentation/http/decorators/public.decorator';
import type { AuthenticatedRequest } from '~/core/auth/presentation/http/types/authenticated-request.type';
import { getClientIp } from '~/shared/http/get-client-ip';

const BEARER_PREFIX = 'bearer ';

const extractBearerToken = (header: string | undefined): string | null => {
  if (!header?.toLowerCase().startsWith(BEARER_PREFIX)) return null;

  return header.slice(BEARER_PREFIX.length).trim() || null;
};

/** Глобальный guard (APP_GUARD): нужен валидный access JWT живой сессии, кроме @Public(). */
@Injectable()
export class AccessAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authenticateUseCase: AuthenticateUseCase,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    request.authSession = await this.authenticateUseCase.execute(
      extractBearerToken(request.headers.authorization),
      { ip: getClientIp(request) },
    );

    return true;
  }
}
