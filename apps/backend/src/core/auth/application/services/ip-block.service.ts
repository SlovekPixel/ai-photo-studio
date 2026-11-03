import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  IP_FAILURES_STORE_PORT,
  type IIpFailuresStorePort,
} from '~/core/auth/application/ports/ip-failures-store.port';
import {
  addIpFailure,
  isIpBlocked,
  isIpFailuresStale,
} from '~/core/auth/domain/rules/ip-block.rule';
import type { IpBlockPolicyType } from '~/core/auth/domain/types/ip-failures.type';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';

const CLEANUP_INTERVAL_MS = 60_000;
const MINUTE_MS = 60_000;

export interface IpFailureResultType {
  failures: number;
  maxFailures: number;
  /** Не null, если эта ошибка привела к блокировке */
  blockedUntil: Date | null;
}

/**
 * Защита от перебора: неудачный вход и запрос без токена считаются ошибками,
 * AUTH_MAX_FAILURES ошибок за AUTH_FAILURE_WINDOW блокируют IP на AUTH_BLOCK_DURATION.
 */
@Injectable()
export class IpBlockService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Security');
  private readonly policy: IpBlockPolicyType;
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    @Inject(IP_FAILURES_STORE_PORT)
    private readonly store: IIpFailuresStorePort,
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    this.policy = {
      maxFailures: config.get('AUTH_MAX_FAILURES'),
      failureWindowMs: config.get('AUTH_FAILURE_WINDOW'),
      blockDurationMs: config.get('AUTH_BLOCK_DURATION'),
    };
  }

  onModuleInit(): void {
    this.cleanupTimer = setInterval(() => void this.removeStale(), CLEANUP_INTERVAL_MS);
    // таймер очистки не должен держать процесс живым при остановке
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.cleanupTimer);
  }

  async getBlockedUntil(ip: string): Promise<Date | null> {
    const entry = await this.store.find(ip);

    return entry?.blockedUntil !== undefined && isIpBlocked(entry, Date.now())
      ? new Date(entry.blockedUntil)
      : null;
  }

  async registerFailure(ip: string, reason: string): Promise<IpFailureResultType> {
    const entry = addIpFailure(await this.store.find(ip), ip, Date.now(), this.policy);
    await this.store.save(entry);

    const blockedUntil = entry.blockedUntil === undefined ? null : new Date(entry.blockedUntil);

    if (blockedUntil)
      this.logger.warn(
        `IP ${ip} заблокирован на ${Math.round(this.policy.blockDurationMs / MINUTE_MS)} мин.`,
        { ip, comment: `Неудачных попыток: ${entry.failures}, последняя — ${reason}` },
      );

    return { failures: entry.failures, maxFailures: this.policy.maxFailures, blockedUntil };
  }

  /** Успешный вход обнуляет счётчик. */
  async reset(ip: string): Promise<void> {
    await this.store.delete(ip);
  }

  private async removeStale(): Promise<void> {
    try {
      const now = Date.now();

      await this.store.deleteWhere((entry) => isIpFailuresStale(entry, now, this.policy));
    } catch (error) {
      this.logger.error(
        'Не удалось очистить счётчики попыток',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
