import { Module } from '@nestjs/common';
import { AuthModule } from '~/core/auth/auth.module';
import { ConfigModule } from '~/core/config/config.module';
import { DatabaseModule } from '~/core/database/database.module';
import { RateLimitModule } from '~/core/rate-limit/rate-limit.module';
import { SecretsModule } from '~/core/secrets/secrets.module';
import { StorageModule } from '~/core/storage/storage.module';
import { GalleryModule } from '~/modules/gallery/gallery.module';
import { COMFY_CLOUD_PORT } from '~/modules/generations/application/ports/comfy-cloud.port';
import { GENERATION_JOBS_STORE_PORT } from '~/modules/generations/application/ports/generation-jobs-store.port';
import { GENERATION_QUEUE_PORT } from '~/modules/generations/application/ports/generation-queue.port';
import { NbpCoversScenario } from '~/modules/generations/application/scenarios/nbp-covers.scenario';
import { NbpFunnelAdaptiveScenario } from '~/modules/generations/application/scenarios/nbp-funnel-adaptive.scenario';
import { NbpFunnelScenario } from '~/modules/generations/application/scenarios/nbp-funnel.scenario';
import {
  GptCoversScenario,
  SeedreamCoversScenario,
} from '~/modules/generations/application/scenarios/pair-covers.scenario';
import {
  GptFunnelAdaptiveScenario,
  SeedreamFunnelAdaptiveScenario,
} from '~/modules/generations/application/scenarios/pair-funnel-adaptive.scenario';
import { TaskRerunScenario } from '~/modules/generations/application/scenarios/task-rerun.scenario';
import { UpscaleScenario } from '~/modules/generations/application/scenarios/upscale.scenario';
import { CloudTaskService } from '~/modules/generations/application/services/cloud-task.service';
import { GenerationInputsService } from '~/modules/generations/application/services/generation-inputs.service';
import { GenerationRunnerService } from '~/modules/generations/application/services/generation-runner.service';
import { GenerationScenariosService } from '~/modules/generations/application/services/generation-scenarios.service';
import { DeleteGenerationResultUseCase } from '~/modules/generations/application/use-cases/delete-generation-result.use-case';
import { DeleteGenerationUseCase } from '~/modules/generations/application/use-cases/delete-generation.use-case';
import { GetGenerationInputUseCase } from '~/modules/generations/application/use-cases/get-generation-input.use-case';
import { GetGenerationJobUseCase } from '~/modules/generations/application/use-cases/get-generation-job.use-case';
import { GetGenerationJobsUseCase } from '~/modules/generations/application/use-cases/get-generation-jobs.use-case';
import { GetGenerationsStatusUseCase } from '~/modules/generations/application/use-cases/get-generations-status.use-case';
import { StartGenerationUseCase } from '~/modules/generations/application/use-cases/start-generation.use-case';
import { StartTaskRerunUseCase } from '~/modules/generations/application/use-cases/start-task-rerun.use-case';
import { StopGenerationUseCase } from '~/modules/generations/application/use-cases/stop-generation.use-case';
import { StopOwnerGenerationsUseCase } from '~/modules/generations/application/use-cases/stop-owner-generations.use-case';
import { VerifyComfyApiKeyUseCase } from '~/modules/generations/application/use-cases/verify-comfy-api-key.use-case';
import { WatchGenerationJobUseCase } from '~/modules/generations/application/use-cases/watch-generation-job.use-case';
import { BullmqGenerationQueueAdapter } from '~/modules/generations/infrastructure/adapters/bullmq-generation-queue.adapter';
import { HttpComfyCloudAdapter } from '~/modules/generations/infrastructure/adapters/http-comfy-cloud.adapter';
import { SqliteGenerationJobsStoreAdapter } from '~/modules/generations/infrastructure/adapters/sqlite-generation-jobs-store.adapter';
import { GenerationJobsController } from '~/modules/generations/presentation/http/generation-jobs.controller';
import { GenerationsController } from '~/modules/generations/presentation/http/generations.controller';
import { UpscaleUploadsController } from '~/modules/generations/presentation/http/upscale-uploads.controller';

/**
 * Генерация изображений через ComfyUI — перенос Python-версии (web/): те же настройки узлов
 * и раскладка результатов, мягкая остановка. Исходники — наборы галереи, результаты — в их results/;
 * задачу закончившейся генерации можно перезапустить с другим промптом — в её же папку.
 * Всё выполняется в Comfy Cloud, ключ к нему — из «Настроек» (core/secrets). Генерации ждут в очереди (BullMQ в Redis), записи о них — в SQLite.
 */
@Module({
  imports: [
    AuthModule,
    ConfigModule,
    DatabaseModule,
    RateLimitModule,
    SecretsModule,
    StorageModule,
    GalleryModule,
  ],
  controllers: [GenerationsController, GenerationJobsController, UpscaleUploadsController],
  providers: [
    StartGenerationUseCase,
    StartTaskRerunUseCase,
    GetGenerationJobsUseCase,
    GetGenerationJobUseCase,
    GetGenerationInputUseCase,
    StopGenerationUseCase,
    DeleteGenerationUseCase,
    DeleteGenerationResultUseCase,
    StopOwnerGenerationsUseCase,
    WatchGenerationJobUseCase,
    GetGenerationsStatusUseCase,
    VerifyComfyApiKeyUseCase,
    GenerationRunnerService,
    GenerationScenariosService,
    GenerationInputsService,
    CloudTaskService,
    NbpCoversScenario,
    NbpFunnelAdaptiveScenario,
    NbpFunnelScenario,
    GptCoversScenario,
    GptFunnelAdaptiveScenario,
    SeedreamCoversScenario,
    SeedreamFunnelAdaptiveScenario,
    UpscaleScenario,
    TaskRerunScenario,
    { provide: COMFY_CLOUD_PORT, useClass: HttpComfyCloudAdapter },
    { provide: GENERATION_JOBS_STORE_PORT, useClass: SqliteGenerationJobsStoreAdapter },
    { provide: GENERATION_QUEUE_PORT, useClass: BullmqGenerationQueueAdapter },
  ],
  exports: [
    // modules/users останавливает генерации заблокированного или удалённого пользователя
    StopOwnerGenerationsUseCase,
    // modules/settings проверяет ключ Comfy, прежде чем сохранить
    VerifyComfyApiKeyUseCase,
  ],
})
export class GenerationsModule {}
