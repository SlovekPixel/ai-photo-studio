import { Module } from '@nestjs/common';
import { ConfigModule } from '~/core/config/config.module';
import { DatabaseModule } from '~/core/database/database.module';
import { SecretsModule } from '~/core/secrets/secrets.module';
import { StorageModule } from '~/core/storage/storage.module';
import { GalleryModule } from '~/modules/gallery/gallery.module';
import { DISK_UPLOADS_REPOSITORY_PORT } from '~/modules/yandex-disk/application/ports/disk-uploads-repository.port';
import { YANDEX_DISK_PORT } from '~/modules/yandex-disk/application/ports/yandex-disk.port';
import { DiskUploadFilesService } from '~/modules/yandex-disk/application/services/disk-upload-files.service';
import { DiskUploadRunnerService } from '~/modules/yandex-disk/application/services/disk-upload-runner.service';
import { GetDiskUploadsUseCase } from '~/modules/yandex-disk/application/use-cases/get-disk-uploads.use-case';
import { GetYandexDiskStatusUseCase } from '~/modules/yandex-disk/application/use-cases/get-yandex-disk-status.use-case';
import { StartDiskUploadUseCase } from '~/modules/yandex-disk/application/use-cases/start-disk-upload.use-case';
import { VerifyYandexDiskTokenUseCase } from '~/modules/yandex-disk/application/use-cases/verify-yandex-disk-token.use-case';
import { HttpYandexDiskAdapter } from '~/modules/yandex-disk/infrastructure/adapters/http-yandex-disk.adapter';
import { SqliteDiskUploadsRepositoryAdapter } from '~/modules/yandex-disk/infrastructure/adapters/sqlite-disk-uploads-repository.adapter';
import { YandexDiskController } from '~/modules/yandex-disk/presentation/http/yandex-disk.controller';

/**
 * Выгрузка результатов генераций на Яндекс Диск компании — по исходным папкам внутри ai_photo_studio.
 * Токен задаёт администратор в «Настройках» (core/secrets), как и ключ Comfy: без него кнопка выгрузки
 * неактивна. Фото уходят в фоне из хранилища S3, ход и итог — в SQLite: сайт показывает их и после
 * перезагрузки страницы.
 */
@Module({
  imports: [ConfigModule, DatabaseModule, SecretsModule, StorageModule, GalleryModule],
  controllers: [YandexDiskController],
  providers: [
    GetYandexDiskStatusUseCase,
    StartDiskUploadUseCase,
    GetDiskUploadsUseCase,
    VerifyYandexDiskTokenUseCase,
    DiskUploadRunnerService,
    DiskUploadFilesService,
    { provide: YANDEX_DISK_PORT, useClass: HttpYandexDiskAdapter },
    { provide: DISK_UPLOADS_REPOSITORY_PORT, useClass: SqliteDiskUploadsRepositoryAdapter },
  ],
  exports: [
    // modules/settings проверяет токен, прежде чем сохранить
    VerifyYandexDiskTokenUseCase,
  ],
})
export class YandexDiskModule {}
