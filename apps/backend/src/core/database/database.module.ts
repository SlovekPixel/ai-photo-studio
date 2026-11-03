import { Module } from '@nestjs/common';
import { ConfigModule } from '~/core/config/config.module';
import { SqliteDatabase } from '~/core/database/infrastructure/sqlite-database';

@Module({
  imports: [ConfigModule],
  providers: [SqliteDatabase],
  exports: [SqliteDatabase],
})
export class DatabaseModule {}
