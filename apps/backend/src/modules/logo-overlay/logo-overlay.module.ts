import { Module } from '@nestjs/common';
import { DatabaseModule } from '~/core/database/database.module';
import { RateLimitModule } from '~/core/rate-limit/rate-limit.module';
import { StorageModule } from '~/core/storage/storage.module';
import { GalleryModule } from '~/modules/gallery/gallery.module';
import { LOGO_OVERLAY_PORT } from '~/modules/logo-overlay/application/ports/logo-overlay.port';
import { LOGO_RUNS_REPOSITORY_PORT } from '~/modules/logo-overlay/application/ports/logo-runs-repository.port';
import { LogoRunLocksService } from '~/modules/logo-overlay/application/services/logo-run-locks.service';
import { VisibleLogoRunService } from '~/modules/logo-overlay/application/services/visible-logo-run.service';
import { AddLogoPhotosUseCase } from '~/modules/logo-overlay/application/use-cases/add-logo-photos.use-case';
import { CreateLogoArchiveTicketUseCase } from '~/modules/logo-overlay/application/use-cases/create-logo-archive-ticket.use-case';
import { CreateLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/create-logo-run.use-case';
import { DeleteLogoFilesUseCase } from '~/modules/logo-overlay/application/use-cases/delete-logo-files.use-case';
import { DeleteLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/delete-logo-run.use-case';
import { FinishLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/finish-logo-run.use-case';
import { GetLogoArchiveUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-archive.use-case';
import { GetLogoFileUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-file.use-case';
import { GetLogoRunUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-run.use-case';
import { GetLogoRunsUseCase } from '~/modules/logo-overlay/application/use-cases/get-logo-runs.use-case';
import { SharpLogoOverlayAdapter } from '~/modules/logo-overlay/infrastructure/adapters/sharp-logo-overlay.adapter';
import { SqliteLogoRunsRepositoryAdapter } from '~/modules/logo-overlay/infrastructure/adapters/sqlite-logo-runs-repository.adapter';
import { LogoRunsController } from '~/modules/logo-overlay/presentation/http/logo-runs.controller';

/**
 * «Добавление логотипа» — перенос приложения ai-logo-added: фирменный логотип на фото из папки. Фото уходят
 * частями и сразу получают логотип; в бакете (logo-overlays/) лежат только результаты, исходники не хранятся.
 * Запуск — «архив»: виден автору и администратору, удаляется по кнопке. Место — в общем лимите галереи,
 * ZIP и пропуска на скачивание — тоже галереи.
 */
@Module({
  imports: [DatabaseModule, StorageModule, RateLimitModule, GalleryModule],
  controllers: [LogoRunsController],
  providers: [
    VisibleLogoRunService,
    LogoRunLocksService,
    GetLogoRunsUseCase,
    CreateLogoRunUseCase,
    GetLogoRunUseCase,
    AddLogoPhotosUseCase,
    GetLogoFileUseCase,
    DeleteLogoFilesUseCase,
    DeleteLogoRunUseCase,
    CreateLogoArchiveTicketUseCase,
    GetLogoArchiveUseCase,
    FinishLogoRunUseCase,
    { provide: LOGO_OVERLAY_PORT, useClass: SharpLogoOverlayAdapter },
    { provide: LOGO_RUNS_REPOSITORY_PORT, useClass: SqliteLogoRunsRepositoryAdapter },
  ],
})
export class LogoOverlayModule {}
