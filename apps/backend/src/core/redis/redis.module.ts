import { Module } from '@nestjs/common';
import { ConfigModule } from '~/core/config/config.module';
import { RedisConnection } from '~/core/redis/infrastructure/redis-connection';

/** Соединение с Redis (REDIS_URL) для адаптеров хранилищ. Один экземпляр на всё приложение. */
@Module({
  imports: [ConfigModule],
  providers: [RedisConnection],
  exports: [RedisConnection],
})
export class RedisModule {}
