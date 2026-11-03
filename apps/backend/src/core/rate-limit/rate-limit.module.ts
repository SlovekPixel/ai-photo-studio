import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { ConfigModule } from '~/core/config/config.module';
import { RATE_LIMIT_MESSAGE } from '~/core/rate-limit/application/constants/rate-limit';
import { UploadSlotsService } from '~/core/rate-limit/application/services/upload-slots.service';

/**
 * Лимит запросов с одного IP на каждый эндпоинт (RATE_LIMIT_MAX за RATE_LIMIT_WINDOW).
 * Счётчики в памяти процесса — как сессии и блокировки IP. Вход и регистрация — строже, см. @AuthRateLimit().
 * Guard регистрируется в AppModule как APP_GUARD: ClientIpThrottlerGuard.
 * Ещё — слоты загрузок с файлами (@UploadSlot()): модули с такими эндпоинтами импортируют этот модуль.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [VALIDATED_CONFIG_PORT],
      useFactory: (config: IValidatedConfigPort) => ({
        throttlers: [{ ttl: config.get('RATE_LIMIT_WINDOW'), limit: config.get('RATE_LIMIT_MAX') }],
        errorMessage: RATE_LIMIT_MESSAGE,
      }),
    }),
  ],
  providers: [UploadSlotsService],
  exports: [UploadSlotsService],
})
export class RateLimitModule {}
