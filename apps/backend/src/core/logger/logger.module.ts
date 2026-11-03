import { Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { ConfigModule } from '~/core/config/config.module';
import { DatabaseModule } from '~/core/database/database.module';
import { LOG_STORE_PORT } from '~/core/logger/application/ports/log-store.port';
import { LOGGER_PORT } from '~/core/logger/application/ports/logger.port';
import { LogRetentionService } from '~/core/logger/application/services/log-retention.service';
import { GetLogsUseCase } from '~/core/logger/application/use-cases/get-logs.use-case';
import { AppLoggerAdapter } from '~/core/logger/infrastructure/adapters/app-logger.adapter';
import { SqliteLogStoreAdapter } from '~/core/logger/infrastructure/adapters/sqlite-log-store.adapter';
import { LogsController } from '~/core/logger/presentation/http/logs.controller';
import { HttpLoggerMiddleware } from '~/core/logger/presentation/http/middlewares/http-logger.middleware';

@Module({
  imports: [ConfigModule, DatabaseModule],
  controllers: [LogsController],
  providers: [
    LogRetentionService,
    GetLogsUseCase,
    { provide: LOG_STORE_PORT, useClass: SqliteLogStoreAdapter },
    { provide: LOGGER_PORT, useClass: AppLoggerAdapter },
  ],
  exports: [LOGGER_PORT],
})
export class LoggerModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HttpLoggerMiddleware).forRoutes('{*path}');
  }
}
