import { Module } from '@nestjs/common';
import { DatabaseModule } from '~/core/database/database.module';
import { RateLimitModule } from '~/core/rate-limit/rate-limit.module';
import { RedisModule } from '~/core/redis/redis.module';
import { StorageModule } from '~/core/storage/storage.module';
import { ARCHIVE_TICKETS_STORE_PORT } from '~/modules/gallery/application/ports/archive-tickets-store.port';
import { PHOTO_SETS_REPOSITORY_PORT } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { RESULT_RUNS_REPOSITORY_PORT } from '~/modules/gallery/application/ports/result-runs-repository.port';
import { ZIP_ARCHIVE_PORT } from '~/modules/gallery/application/ports/zip-archive.port';
import { PhotoSetWriterService } from '~/modules/gallery/application/services/photo-set-writer.service';
import { AttachRunInputsUseCase } from '~/modules/gallery/application/use-cases/attach-run-inputs.use-case';
import { CopyPhotosUseCase } from '~/modules/gallery/application/use-cases/copy-photos.use-case';
import { CreatePhotoSetUseCase } from '~/modules/gallery/application/use-cases/create-photo-set.use-case';
import { CreateResultRunArchiveTicketUseCase } from '~/modules/gallery/application/use-cases/create-result-run-archive-ticket.use-case';
import { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import { DeletePhotoSetUseCase } from '~/modules/gallery/application/use-cases/delete-photo-set.use-case';
import { DeletePhotoUseCase } from '~/modules/gallery/application/use-cases/delete-photo.use-case';
import { DeleteResultFileUseCase } from '~/modules/gallery/application/use-cases/delete-result-file.use-case';
import { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import { DeleteRunFilesUseCase } from '~/modules/gallery/application/use-cases/delete-run-files.use-case';
import { DiscardEmptyResultRunUseCase } from '~/modules/gallery/application/use-cases/discard-empty-result-run.use-case';
import { GetPhotoFileUseCase } from '~/modules/gallery/application/use-cases/get-photo-file.use-case';
import { GetPhotoSetSourcesUseCase } from '~/modules/gallery/application/use-cases/get-photo-set-sources.use-case';
import { GetPhotoSetUseCase } from '~/modules/gallery/application/use-cases/get-photo-set.use-case';
import { GetResultRunFileNamesUseCase } from '~/modules/gallery/application/use-cases/get-result-run-file-names.use-case';
import { GetPhotoSetsUseCase } from '~/modules/gallery/application/use-cases/get-photo-sets.use-case';
import { GetResultFileUseCase } from '~/modules/gallery/application/use-cases/get-result-file.use-case';
import { GetResultRunArchiveUseCase } from '~/modules/gallery/application/use-cases/get-result-run-archive.use-case';
import { GetStorageUsageUseCase } from '~/modules/gallery/application/use-cases/get-storage-usage.use-case';
import { GetResultRunUseCase } from '~/modules/gallery/application/use-cases/get-result-run.use-case';
import { RenamePhotoSetUseCase } from '~/modules/gallery/application/use-cases/rename-photo-set.use-case';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import { UploadPhotosUseCase } from '~/modules/gallery/application/use-cases/upload-photos.use-case';
import { RedisArchiveTicketsStoreAdapter } from '~/modules/gallery/infrastructure/adapters/redis-archive-tickets-store.adapter';
import { SqlitePhotoSetsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-photo-sets-repository.adapter';
import { SqliteResultRunsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-result-runs-repository.adapter';
import { YazlZipArchiveAdapter } from '~/modules/gallery/infrastructure/adapters/yazl-zip-archive.adapter';
import { PhotoSetsController } from '~/modules/gallery/presentation/http/photo-sets.controller';

/**
 * Галерея: наборы фото, общие для всех вошедших. Папка с компьютера пользователя грузится частями,
 * каждое фото проверяется по содержимому. Генерации кладут результаты в results/ набора,
 * их можно скачать одним ZIP; перезапуск задачи кладёт новый результат в папку той же генерации.
 * Опись и объёмы — в SQLite, файлы — в бакете S3 Selectel (core/storage), пропуска на скачивание — в Redis.
 */
@Module({
  imports: [DatabaseModule, StorageModule, RateLimitModule, RedisModule],
  controllers: [PhotoSetsController],
  providers: [
    GetPhotoSetsUseCase,
    GetStorageUsageUseCase,
    CreatePhotoSetUseCase,
    GetPhotoSetUseCase,
    RenamePhotoSetUseCase,
    UploadPhotosUseCase,
    CopyPhotosUseCase,
    GetPhotoFileUseCase,
    DeletePhotoUseCase,
    DeletePhotoSetUseCase,
    GetResultRunUseCase,
    GetResultFileUseCase,
    DeleteResultFileUseCase,
    CreateResultRunArchiveTicketUseCase,
    GetResultRunArchiveUseCase,
    GetPhotoSetSourcesUseCase,
    GetResultRunFileNamesUseCase,
    CreateResultRunUseCase,
    AttachRunInputsUseCase,
    SaveResultFileUseCase,
    DiscardEmptyResultRunUseCase,
    DeleteResultRunUseCase,
    DeleteRunFilesUseCase,
    PhotoSetWriterService,
    { provide: PHOTO_SETS_REPOSITORY_PORT, useClass: SqlitePhotoSetsRepositoryAdapter },
    { provide: RESULT_RUNS_REPOSITORY_PORT, useClass: SqliteResultRunsRepositoryAdapter },
    { provide: ARCHIVE_TICKETS_STORE_PORT, useClass: RedisArchiveTicketsStoreAdapter },
    { provide: ZIP_ARCHIVE_PORT, useClass: YazlZipArchiveAdapter },
  ],
  exports: [
    // modules/generations берёт исходники из наборов и сохраняет результаты в их results/
    GetPhotoSetSourcesUseCase,
    CreateResultRunUseCase,
    AttachRunInputsUseCase,
    SaveResultFileUseCase,
    DiscardEmptyResultRunUseCase,
    DeleteResultRunUseCase,
    // результат по одному удаляют через генерации: так и история знает, что файла больше нет
    DeleteResultFileUseCase,
    // перезапуск задачи кладёт новый результат в папку той же генерации под свободным именем
    GetResultRunFileNamesUseCase,
    DeleteRunFilesUseCase,
  ],
})
export class GalleryModule {}
