import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ZodSerializerInterceptor, ZodValidationPipe } from 'nestjs-zod';
import { AuthModule } from '~/core/auth/auth.module';
import { AccessAuthGuard } from '~/core/auth/presentation/http/guards/access-auth.guard';
import { IpBlockGuard } from '~/core/auth/presentation/http/guards/ip-block.guard';
import { ConfigModule } from '~/core/config/config.module';
import { LoggerModule } from '~/core/logger/logger.module';
import { ClientIpThrottlerGuard } from '~/core/rate-limit/presentation/http/guards/client-ip-throttler.guard';
import { RateLimitModule } from '~/core/rate-limit/rate-limit.module';
import { ExceptionsModule } from '~/filters/exceptions/exceptions.module';
import { GalleryModule } from '~/modules/gallery/gallery.module';
import { GenerationsModule } from '~/modules/generations/generations.module';
import { LogoOverlayModule } from '~/modules/logo-overlay/logo-overlay.module';
import { SettingsModule } from '~/modules/settings/settings.module';
import { UsersModule } from '~/modules/users/users.module';
import { YandexDiskModule } from '~/modules/yandex-disk/yandex-disk.module';

@Module({
  imports: [
    // core
    ConfigModule,
    LoggerModule,
    RateLimitModule,
    AuthModule,
    ExceptionsModule,
    // фичи
    GalleryModule,
    GenerationsModule,
    UsersModule,
    YandexDiskModule,
    SettingsModule,
    LogoOverlayModule,
  ],
  providers: [
    // guards выполняются в порядке регистрации: блокировка IP → лимит запросов → токен
    { provide: APP_GUARD, useClass: IpBlockGuard },
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
    // всё закрыто, @Public() — исключение
    { provide: APP_GUARD, useClass: AccessAuthGuard },
    // вход валидируется DTO из createZodDto
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    // выход прогоняется через схему из @ZodResponse: лишние поля не утекают наружу
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
  ],
})
export class AppModule {}
