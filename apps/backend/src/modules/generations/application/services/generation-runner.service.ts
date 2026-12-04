import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { GENERATION_WORKFLOW_TITLES, isFunnelAdaptiveWorkflow } from 'constants/generations';
import type { GenerationErrorType } from 'types/generations';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { AttachRunInputsUseCase } from '~/modules/gallery/application/use-cases/attach-run-inputs.use-case';
import { CreateResultRunUseCase } from '~/modules/gallery/application/use-cases/create-result-run.use-case';
import { DeleteResultRunUseCase } from '~/modules/gallery/application/use-cases/delete-result-run.use-case';
import { DiscardEmptyResultRunUseCase } from '~/modules/gallery/application/use-cases/discard-empty-result-run.use-case';
import { SaveResultFileUseCase } from '~/modules/gallery/application/use-cases/save-result-file.use-case';
import { MAX_GENERATION_ITEMS } from '~/modules/generations/application/constants/generation-limits';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import { createTooManyItemsError } from '~/modules/generations/application/errors/generations-errors';
import { toGenerationError } from '~/modules/generations/application/mappers/generation-job.mapper';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import {
  GENERATION_QUEUE_PORT,
  type IGenerationQueuePort,
} from '~/modules/generations/application/ports/generation-queue.port';
import type {
  GenerationPlanType,
  GenerationRunContextType,
} from '~/modules/generations/application/scenarios/generation-scenario.type';
import { GenerationScenariosService } from '~/modules/generations/application/services/generation-scenarios.service';
import { ComfyError } from '~/modules/generations/domain/errors/comfy.error';
import {
  isItemActive,
  resolveFinalStatus,
} from '~/modules/generations/domain/rules/generation-job.rule';
import {
  hasStoredImages,
  storedImagesOf,
  toStoredInputsPrefix,
} from '~/modules/generations/domain/rules/stored-input.rule';
import type { StoredGenerationInputType } from '~/modules/generations/domain/types/generation-input.type';
import type {
  GenerationJobPatchType,
  GenerationJobSummaryRecordType,
} from '~/modules/generations/domain/types/generation-job.type';

interface RunStateType {
  stopRequested: boolean;
  /** Ошибка, прервавшая генерацию: новые задачи после неё не запускаются. */
  fatal: GenerationErrorType | null;
  controller: AbortController;
  done: Promise<void>;
}

const describeError = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Выполняет генерации из очереди: по одной (GENERATION_MAX_ACTIVE_JOBS), в каждой — по 5 задач Cloud.
 * Остановка мягкая, как в Python-версии: из очереди генерация снимается сразу,
 * у идущей запущенные задачи дорабатывают, новые не начинаются.
 */
@Injectable()
export class GenerationRunnerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Generations');
  private readonly runs = new Map<string, RunStateType>();

  constructor(
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    @Inject(GENERATION_QUEUE_PORT)
    private readonly queue: IGenerationQueuePort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly scenarios: GenerationScenariosService,
    private readonly createResultRun: CreateResultRunUseCase,
    private readonly attachRunInputs: AttachRunInputsUseCase,
    private readonly saveResultFile: SaveResultFileUseCase,
    private readonly discardEmptyResultRun: DiscardEmptyResultRunUseCase,
    private readonly deleteResultRun: DeleteResultRunUseCase,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.recover();
    this.queue.process((jobId) => this.runQueued(jobId));
  }

  /** Мягкая остановка. null — генерация уже не идёт. */
  async requestStop(jobId: string): Promise<GenerationJobSummaryRecordType | null> {
    const cancelled = await this.jobs.closeQueued(jobId, {
      status: 'stopped',
      error: null,
      finishedAt: new Date(),
    });

    if (cancelled) {
      await this.queue.remove(jobId);
      await this.discardStoredInputs(jobId);

      return cancelled;
    }

    const run = this.runs.get(jobId);
    if (!run || run.stopRequested) return null;

    run.stopRequested = true;

    return this.jobs.update(jobId, { status: 'stopping' });
  }

  /** Ждёт окончания идущей генерации — для тестов. */
  async waitFor(jobId: string): Promise<void> {
    await this.runs.get(jobId)?.done;
  }

  async onModuleDestroy(): Promise<void> {
    // процесс останавливается: ожидание ComfyUI прерывается, иначе выход затянулся бы на минуты
    for (const run of this.runs.values()) {
      run.stopRequested = true;
      run.controller.abort();
    }

    await Promise.allSettled([...this.runs.values()].map(({ done }) => done));
  }

  /** Генерация из очереди: план — по текущему составу наборов, они могли измениться за время ожидания. */
  private async runQueued(jobId: string): Promise<void> {
    const job = await this.jobs.findById(jobId);
    // сняли с очереди, пока ждала, или удалили по сроку хранения
    if (!job || job.status !== 'queued') return;

    const startedAt = new Date();
    let plan: GenerationPlanType;
    let resultsFolder: string;

    try {
      plan = await this.scenarios.prepare(job.workflow, job.input, {
        validatePhotoSections: false,
      });
      if (plan.items.length > MAX_GENERATION_ITEMS)
        throw createTooManyItemsError(plan.items.length);

      // своя папка — или папка исходной генерации у перезапуска задачи
      const resultsRun = plan.resultsRun ?? {
        id: job.id,
        name: job.name,
        ownerId: job.ownerId,
        ownerLogin: job.ownerLogin,
        startedAt,
      };
      resultsFolder = await this.createResultRun.execute({
        runId: resultsRun.id,
        name: resultsRun.name,
        setId: plan.resultsSet.id,
        workflow: job.workflow,
        ownerId: resultsRun.ownerId,
        ownerLogin: resultsRun.ownerLogin,
        startedAt: resultsRun.startedAt,
      });
      // изображения формы остаются с генерацией — для истории; место в хранилище они занимают с этой минуты.
      // У перезапуска это файлы исходной генерации — они уже числятся за ней
      if (!plan.resultsRun)
        await this.attachRunInputs.execute(
          job.id,
          storedImagesOf(job.input).map(({ image }) => ({
            name: image.originalName,
            storageKey: image.key,
            mimeType: image.mimeType,
            size: image.size,
          })),
        );
    } catch (error) {
      // набор удалили или опустошили, пока генерация ждала очереди, или не хватило места
      const failure = toGenerationError(error);
      await this.jobs.closeQueued(job.id, {
        status: 'failed',
        error: failure,
        finishedAt: new Date(),
      });
      await this.discardEmptyResultRun.execute(job.id);
      await this.discardStoredInputs(job.id, job.input);
      this.logger.warn(`Генерация ${job.id} (${job.ownerLogin}) не началась: ${failure.message}`);

      return;
    }

    const started = await this.jobs.start(job.id, { items: plan.items, resultsFolder, startedAt });
    // сняли с очереди в последний момент: файлы изображений формы остановка уже удалила, осталась опись.
    // Папку исходной генерации перезапуск не удаляет — разве что заведённую заново и пустую
    if (!started) {
      if (plan.resultsRun) await this.discardEmptyResultRun.execute(plan.resultsRun.id);
      else await this.deleteResultRun.execute(job.id);

      return;
    }

    const run: RunStateType = {
      stopRequested: false,
      fatal: null,
      controller: new AbortController(),
      done: Promise.resolve(),
    };

    this.runs.set(job.id, run);
    run.done = this.execute(started, plan, run)
      .catch((error: unknown) => this.logger.error(`Генерация ${job.id} не завершилась`, error))
      .finally(() => this.runs.delete(job.id));

    await run.done;
  }

  private async execute(
    job: GenerationJobSummaryRecordType,
    plan: GenerationPlanType,
    run: RunStateType,
  ): Promise<void> {
    const update = (patch: GenerationJobPatchType) => this.jobs.update(job.id, patch);
    const resultsRunId = plan.resultsRun?.id ?? job.id;

    const context: GenerationRunContextType = {
      signal: run.controller.signal,
      canStartNext: () => !run.stopRequested && !run.fatal && !run.controller.signal.aborted,
      setStatus: async (indexes, status) => {
        await update({ items: { indexes, status, error: null } });
      },
      fail: async (indexes, error) => {
        const generationError = toGenerationError(error);

        await update({ items: { indexes, status: 'failed', error: generationError } });
        if (error instanceof ComfyError && error.isFatal) run.fatal ??= generationError;
      },
      saveResult: async (index, name, data) => {
        const sources = plan.items[index]!.sources;
        const photo = sources.find((source) => source.kind === 'photo');
        const sourceFolder = photo
          ? photo.sourceFolder
          : sources.find((source) => source.sourceFolder)?.sourceFolder;
        const adaptiveSourceFolder = isFunnelAdaptiveWorkflow(job.workflow)
          ? sources[1]?.sourceFolder
          : undefined;
        const fileId = await this.saveResultFile.execute(
          resultsRunId,
          name,
          data,
          sourceFolder,
          adaptiveSourceFolder,
        );
        await this.jobs.setItemResult(job.id, index, fileId);
      },
    };

    try {
      await plan.run(context);
    } catch (error) {
      run.fatal ??= toGenerationError(error);
    }

    // уборка — до итогового статуса: тот, кто дождался «готово», не застанет хвостов.
    // Изображения формы остаются: по ним история показывает вход. Папка исходной генерации
    // у перезапуска убирается, только если в ней совсем ничего нет
    await this.discardEmptyResultRun.execute(resultsRunId);
    await this.finish(job, run);
  }

  /** Невзятые задачи — «не запущены», итог генерации — в зависимости от остановки и ошибки. */
  private async finish(job: GenerationJobSummaryRecordType, run: RunStateType): Promise<void> {
    const current = await this.jobs.findById(job.id);
    const notStarted =
      current?.items.flatMap((item, index) => (item.status === 'pending' ? [index] : [])) ?? [];

    if (notStarted.length > 0)
      await this.jobs.update(job.id, { items: { indexes: notStarted, status: 'skipped' } });

    const status = resolveFinalStatus({
      stopRequested: run.stopRequested,
      failed: Boolean(run.fatal),
    });
    const finished = await this.jobs.update(job.id, {
      status,
      error: run.fatal,
      finishedAt: new Date(),
    });

    const counts = finished?.counts ?? job.counts;
    const summary =
      `Генерация «${GENERATION_WORKFLOW_TITLES[job.workflow]}» (${job.ownerLogin}): ${status}, ` +
      `готово ${counts.done} из ${counts.total}, ошибок ${counts.failed}, не запущено ${counts.skipped}`;

    // в журнал попадают генерации с ошибками; удачные — только в консоль
    if (run.fatal) this.logger.warn(`${summary}. ${run.fatal.message}`);
    else if (counts.failed > 0) this.logger.warn(summary);
    else this.logger.log(summary);
  }

  /**
   * После рестарта: начатые генерации не продолжаются — их задачи могли уже стоить кредитов,
   * а результат ComfyUI потерян. Ждавшие очереди ставятся в неё снова: Redis мог их не сохранить.
   */
  private async recover(): Promise<void> {
    const interrupted = await this.jobs.findByStatus(['running', 'stopping']);
    const error: GenerationErrorType = {
      message: GENERATIONS_MESSAGES.interruptedByRestart,
      details: GENERATIONS_MESSAGES.interruptedByRestartDetails,
    };

    for (const { id } of interrupted) {
      const job = await this.jobs.findById(id);
      if (!job) continue;

      const active = job.items.flatMap((item, index) => (isItemActive(item.status) ? [index] : []));
      const pending = job.items.flatMap((item, index) =>
        item.status === 'pending' ? [index] : [],
      );

      if (active.length > 0)
        await this.jobs.update(id, { items: { indexes: active, status: 'failed', error } });
      if (pending.length > 0)
        await this.jobs.update(id, { items: { indexes: pending, status: 'skipped' } });
      await this.jobs.update(id, { status: 'failed', error, finishedAt: new Date() });
      await this.discardEmptyResultRun.execute(job.resultsRunId);
    }

    if (interrupted.length > 0)
      this.logger.warn(`Прервано перезапуском сервера генераций: ${interrupted.length}`);

    for (const { id } of await this.jobs.findByStatus(['queued'])) {
      try {
        await this.queue.enqueue(id);
      } catch (enqueueError) {
        this.logger.warn(
          `Генерации в очереди не восстановлены — Redis недоступен: ${describeError(enqueueError)}`,
        );
        break;
      }
    }
  }

  /** Генерация так и не началась — изображения формы не нужны. Ошибку хранилища не пробрасываем. */
  private async discardStoredInputs(
    jobId: string,
    input?: StoredGenerationInputType,
  ): Promise<void> {
    if (input && !hasStoredImages(input)) return;

    try {
      await this.storage.deleteByPrefix(toStoredInputsPrefix(jobId));
    } catch (error) {
      this.logger.warn(
        `Не удалось удалить изображения генерации ${jobId}: ${describeError(error)}`,
      );
    }
  }
}
