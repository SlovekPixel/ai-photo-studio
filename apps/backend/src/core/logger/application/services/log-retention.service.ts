import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { LOG_STORE_PORT, type ILogStorePort } from '~/core/logger/application/ports/log-store.port';

const HOUR_MS = 3_600_000;

/** Ротация журнала: записи старше LOG_RETENTION удаляются при старте и затем периодически. */
@Injectable()
export class LogRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LogRetentionService.name);
  private readonly retentionMs: number;
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    @Inject(LOG_STORE_PORT)
    private readonly store: ILogStorePort,
    @Inject(VALIDATED_CONFIG_PORT)
    private readonly config: IValidatedConfigPort,
  ) {
    this.retentionMs = config.get('LOG_RETENTION');
  }

  onModuleInit(): void {
    void this.removeExpired();

    this.cleanupTimer = setInterval(
      () => void this.removeExpired(),
      this.config.get('LOG_CLEANUP_INTERVAL'),
    );
    // таймер ротации не должен держать процесс живым при остановке
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.cleanupTimer);
  }

  async removeExpired(): Promise<number> {
    try {
      const removed = await this.store.deleteOlderThan(new Date(Date.now() - this.retentionMs));

      if (removed > 0)
        this.logger.log(
          `Удалено записей журнала старше ${Math.round(this.retentionMs / HOUR_MS)} ч: ${removed}`,
        );

      return removed;
    } catch (error) {
      this.logger.error(
        'Не удалось очистить журнал',
        error instanceof Error ? error.stack : String(error),
      );

      return 0;
    }
  }
}
