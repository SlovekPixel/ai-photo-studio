import { Module } from '@nestjs/common';
import { DatabaseModule } from '~/core/database/database.module';
import { RateLimitModule } from '~/core/rate-limit/rate-limit.module';
import { RedisModule } from '~/core/redis/redis.module';
import { StorageModule } from '~/core/storage/storage.module';
import { CATEGORIES_REPOSITORY_PORT } from '~/modules/gallery/application/ports/categories-repository.port';
import { ARCHIVE_TICKETS_STORE_PORT } from '~/modules/gallery/application/ports/archive-tickets-store.port';
import { PHOTO_SETS_REPOSITORY_PORT } from '~/modules/gallery/application/ports/photo-sets-repository.port';
import { RESULT_RUNS_REPOSITORY_PORT } from '~/modules/gallery/application/ports/result-runs-repository.port';
import { ZIP_ARCHIVE_PORT } from '~/modules/gallery/application/ports/zip-archive.port';
import { PhotoSetWriterService } from '~/modules/gallery/application/services/photo-set-writer.service';
import { AttachRunInputsUseCase } from '~/modules/gallery/application/use-cases/attach-run-inputs.use-case';
import { CreatePhotoSetUseCase } from '~/modules/gallery/application/use-cases/create-photo-set.use-case';
import { CreateUpscaleUploadUseCase } from '~/modules/gallery/application/use-cases/create-upscale-upload.use-case';
import { CreateResultRunArchiveTicketUseCase } from '~/modules/gallery/application/use-cases/create-result-run-archive-ticket.use-case';
import { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import { DeletePhotoSetUseCase } from '~/modules/gallery/application/use-cases/delete-photo-set.use-case';
import { DeletePhotosUseCase } from '~/modules/gallery/application/use-cases/delete-photos.use-case';
import { DeleteResultFileUseCase } from '~/modules/gallery/application/use-cases/delete-result-file.use-case';
import { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import { DeleteRunFilesUseCase } from '~/modules/gallery/application/use-cases/delete-run-files.use-case';
import { DiscardEmptyResultRunUseCase } from '~/modules/gallery/application/use-cases/discard-empty-result-run.use-case';
import { GetGalleryPhotoUseCase } from '~/modules/gallery/application/use-cases/get-gallery-photo.use-case';
import { GetPhotoFileUseCase } from '~/modules/gallery/application/use-cases/get-photo-file.use-case';
import { GetPhotoSetSourcesUseCase } from '~/modules/gallery/application/use-cases/get-photo-set-sources.use-case';
import { GetPhotoSetUseCase } from '~/modules/gallery/application/use-cases/get-photo-set.use-case';
import { GetResultRunFileNamesUseCase } from '~/modules/gallery/application/use-cases/get-result-run-file-names.use-case';
import { GetPhotoSetsUseCase } from '~/modules/gallery/application/use-cases/get-photo-sets.use-case';
import { GetResultFileUseCase } from '~/modules/gallery/application/use-cases/get-result-file.use-case';
import { GetResultRunArchiveUseCase } from '~/modules/gallery/application/use-cases/get-result-run-archive.use-case';
import { GetStorageUsageUseCase } from '~/modules/gallery/application/use-cases/get-storage-usage.use-case';
import { GetResultRunUseCase } from '~/modules/gallery/application/use-cases/get-result-run.use-case';
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import { PickResultFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-files.use-case';
import { CreateResultsArchiveTicketUseCase } from '~/modules/gallery/application/use-cases/create-results-archive-ticket.use-case';
import { GetResultsArchiveUseCase } from '~/modules/gallery/application/use-cases/get-results-archive.use-case';
import { ManageCategoriesUseCase } from '~/modules/gallery/application/use-cases/manage-categories.use-case';
import { RenamePhotoSetUseCase } from '~/modules/gallery/application/use-cases/rename-photo-set.use-case';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import { UploadPhotosUseCase } from '~/modules/gallery/application/use-cases/upload-photos.use-case';
import { SqliteCategoriesRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-categories-repository.adapter';
import { RedisArchiveTicketsStoreAdapter } from '~/modules/gallery/infrastructure/adapters/redis-archive-tickets-store.adapter';
import { SqlitePhotoSetsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-photo-sets-repository.adapter';
import { SqliteResultRunsRepositoryAdapter } from '~/modules/gallery/infrastructure/adapters/sqlite-result-runs-repository.adapter';
import { YazlZipArchiveAdapter } from '~/modules/gallery/infrastructure/adapters/yazl-zip-archive.adapter';
import { PhotoSetCategoriesController } from '~/modules/gallery/presentation/http/photo-set-categories.controller';
import { PhotoSetsController } from '~/modules/gallery/presentation/http/photo-sets.controller';
import { ResultsArchiveController } from '~/modules/gallery/presentation/http/results-archive.controller';

/**
 * Галерея: дерево папок — раздел (фото товара или контент WB) → общие подкатегории → наборы;
 * смотрят все вошедшие, меняет администратор. Папка с компьютера грузится в набор частями,
 * каждое фото проверяется по содержимому. Генерации кладут результаты в results/ набора,
 * их можно скачать одним ZIP или выгрузить на Яндекс Диск (modules/yandex-disk); перезапуск задачи кладёт новый результат в папку той же генерации.
 * Опись и объёмы — в SQLite, файлы — в бакете S3 Selectel (core/storage), пропуска на скачивание — в Redis.
 */
@Module({
  imports: [DatabaseModule, StorageModule, RateLimitModule, RedisModule],
  controllers: [PhotoSetsController, PhotoSetCategoriesController, ResultsArchiveController],
  providers: [
    GetPhotoSetsUseCase,
    GetStorageUsageUseCase,
    CreatePhotoSetUseCase,
    CreateUpscaleUploadUseCase,
    GetPhotoSetUseCase,
    RenamePhotoSetUseCase,
    UploadPhotosUseCase,
    GetPhotoFileUseCase,
    DeletePhotosUseCase,
    ManageCategoriesUseCase,
    GetGalleryPhotoUseCase,
    DeletePhotoSetUseCase,
    GetResultRunUseCase,
    GetResultFileUseCase,
    DeleteResultFileUseCase,
    PickResultRunFilesUseCase,
    PickResultFilesUseCase,
    CreateResultRunArchiveTicketUseCase,
    GetResultRunArchiveUseCase,
    CreateResultsArchiveTicketUseCase,
    GetResultsArchiveUseCase,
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
    { provide: CATEGORIES_REPOSITORY_PORT, useClass: SqliteCategoriesRepositoryAdapter },
    { provide: RESULT_RUNS_REPOSITORY_PORT, useClass: SqliteResultRunsRepositoryAdapter },
    { provide: ARCHIVE_TICKETS_STORE_PORT, useClass: RedisArchiveTicketsStoreAdapter },
    { provide: ZIP_ARCHIVE_PORT, useClass: YazlZipArchiveAdapter },
  ],
  exports: [
    // modules/generations берёт исходники из наборов и сохраняет результаты в их results/
    GetPhotoSetSourcesUseCase,
    // изображение формы генерации можно взять из галереи вместо файла
    GetGalleryPhotoUseCase,
    CreateUpscaleUploadUseCase,
    UploadPhotosUseCase,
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
    // modules/yandex-disk выгружает результаты — те же, что ушли бы в архив: одной генерации или разных
    PickResultRunFilesUseCase,
    PickResultFilesUseCase,
    // modules/logo-overlay: архив фото с логотипом — тем же ZIP и пропусками, место — тем же числом
    ARCHIVE_TICKETS_STORE_PORT,
    ZIP_ARCHIVE_PORT,
    GetStorageUsageUseCase,
  ],
})
export class GalleryModule {}
