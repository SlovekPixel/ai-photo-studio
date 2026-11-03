import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { createIpBlockedError } from '~/core/auth/application/errors/auth-errors';
import { IpBlockService } from '~/core/auth/application/services/ip-block.service';
import { getClientIp } from '~/shared/http/get-client-ip';

/** Глобальный guard (APP_GUARD, первым): заблокированный IP получает 429 на любой запрос. */
@Injectable()
export class IpBlockGuard implements CanActivate {
  constructor(private readonly ipBlock: IpBlockService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const ip = getClientIp(context.switchToHttp().getRequest<Request>());
    const blockedUntil = await this.ipBlock.getBlockedUntil(ip);

    if (blockedUntil) throw createIpBlockedError(blockedUntil);

    return true;
  }
}
