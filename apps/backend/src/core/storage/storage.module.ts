import { Module } from '@nestjs/common';
import { ConfigModule } from '~/core/config/config.module';
import { FILE_STORAGE_PORT } from '~/core/storage/application/ports/file-storage.port';
import { S3FileStorageAdapter } from '~/core/storage/infrastructure/adapters/s3-file-storage.adapter';

/** Файловое хранилище за FILE_STORAGE_PORT — бакет S3 Selectel (STORAGE_S3_*). */
@Module({
  imports: [ConfigModule],
  providers: [{ provide: FILE_STORAGE_PORT, useClass: S3FileStorageAdapter }],
  exports: [FILE_STORAGE_PORT],
})
export class StorageModule {}
