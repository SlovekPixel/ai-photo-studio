import { HttpStatus, Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Redis, ReplyError } from 'ioredis';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { REDIS_MESSAGES } from '~/core/redis/application/constants/redis-messages';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

// свои ключи в общем Redis: ai-photo-studio:session:*, ai-photo-studio:invites и т.д.
const KEY_PREFIX = 'ai-photo-studio:';
// без Redis запрос получает ошибку за секунды, а не ждёт всех попыток переподключения
const COMMAND_TIMEOUT_MS = 3_000;

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Общее соединение с Redis для состояния, которое должно пережить рестарт бэкенда: сессии, ссылки-приглашения.
 * У очереди генераций свои соединения — BullMQ требует для них особых настроек.
 * Подключается при первой команде: тесты с хранилищами в памяти Redis не трогают.
 */
@Injectable()
export class RedisConnection implements OnModuleDestroy {
  private readonly logger = new Logger('Redis');
  private readonly redis: Redis;
  /** Недоступность Redis пишется в журнал один раз, а не на каждую попытку переподключения. */
  private unavailableReported = false;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
  ) {
    this.redis = new Redis(config.get('REDIS_URL'), {
      keyPrefix: KEY_PREFIX,
      lazyConnect: true,
      commandTimeout: COMMAND_TIMEOUT_MS,
      maxRetriesPerRequest: 1,
    });
    this.redis.on('error', (error) => this.reportUnavailable(error));
    this.redis.on('ready', () => {
      if (!this.unavailableReported) return;

      this.unavailableReported = false;
      this.logger.log('Redis снова доступен: вход и ссылки-приглашения работают');
    });
  }

  /**
   * Команды Redis. Недоступен — ErrorWithDetails 503: приложение исправно, ждёт Redis.
   * Ошибка, которую вернул сам Redis (скрипт, тип ключа), — баг, она уходит дальше как есть.
   */
  async run<T>(command: (redis: Redis) => Promise<T>): Promise<T> {
    try {
      return await command(this.redis);
    } catch (error) {
      if (error instanceof ReplyError) throw error;

      throw new ErrorWithDetails({
        status: HttpStatus.SERVICE_UNAVAILABLE,
        message: REDIS_MESSAGES.unavailable,
        details: `${REDIS_MESSAGES.unavailableDetails}\n${describeError(error)}`,
      });
    }
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }

  private reportUnavailable(error: unknown): void {
    if (this.unavailableReported) return;

    this.unavailableReported = true;
    this.logger.warn(
      `Redis недоступен — вход и ссылки-приглашения не работают: ${describeError(error)}`,
    );
  }
}
