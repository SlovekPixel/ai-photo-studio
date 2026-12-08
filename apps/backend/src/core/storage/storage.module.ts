import { Module } from '@nestjs/common';
import { ConfigModule } from '~/core/config/config.module';
import { DatabaseModule } from '~/core/database/database.module';
import { SecretsModule } from '~/core/secrets/secrets.module';
import { FILE_STORAGE_PORT } from '~/core/storage/application/ports/file-storage.port';
import { PhotoFileService } from '~/core/storage/application/services/photo-file.service';
import { StorageActivityService } from '~/core/storage/application/services/storage-activity.service';
import { ManagedS3StorageAdapter } from '~/core/storage/infrastructure/adapters/managed-s3-storage.adapter';
import { StorageMutationInterceptor } from '~/core/storage/presentation/http/storage-mutation.interceptor';

@Module({
  imports: [ConfigModule, DatabaseModule, SecretsModule],
  providers: [
    PhotoFileService,
    StorageActivityService,
    ManagedS3StorageAdapter,
    StorageMutationInterceptor,
    { provide: FILE_STORAGE_PORT, useExisting: ManagedS3StorageAdapter },
  ],
  exports: [
    PhotoFileService,
    FILE_STORAGE_PORT,
    ManagedS3StorageAdapter,
    StorageMutationInterceptor,
    StorageActivityService,
  ],
})
export class StorageModule {}
