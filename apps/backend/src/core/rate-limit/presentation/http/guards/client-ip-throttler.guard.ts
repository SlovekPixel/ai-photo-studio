import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { getClientIp } from '~/shared/http/get-client-ip';

/**
 * Глобальный лимит запросов (APP_GUARD). Считает по тому же IP, что журнал и блокировка IP:
 * с учётом trust proxy и с ::ffff:-адресами, приведёнными к IPv4.
 */
@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(request: Record<string, unknown>): Promise<string> {
    return getClientIp(request as unknown as Request);
  }
}
