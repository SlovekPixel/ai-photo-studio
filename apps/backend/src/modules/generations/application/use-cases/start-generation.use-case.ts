import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { GENERATION_MODEL_OPTIONS, GENERATION_WORKFLOW_TITLES } from 'constants/generations';
import type { AuthUserType } from 'types/auth';
import type { GenerationJobType, GenerationWorkflowType } from 'types/generations';
import { CheckUserActiveUseCase } from '~/core/auth/application/use-cases/check-user-active.use-case';
import {
  type IIntegrationSecretsPort,
  INTEGRATION_SECRETS_PORT,
} from '~/core/secrets/application/ports/integration-secrets.port';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { MAX_GENERATION_ITEMS } from '~/modules/generations/application/constants/generation-limits';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import {
  createApiKeyMissingError,
  createOwnerBusyError,
  createQueueUnavailableError,
  createTooManyItemsError,
} from '~/modules/generations/application/errors/generations-errors';
import {
  toGenerationError,
  toGenerationJob,
} from '~/modules/generations/application/mappers/generation-job.mapper';
import {
  GENERATION_JOBS_STORE_PORT,
  type IGenerationJobsStorePort,
} from '~/modules/generations/application/ports/generation-jobs-store.port';
import {
  GENERATION_QUEUE_PORT,
  type IGenerationQueuePort,
} from '~/modules/generations/application/ports/generation-queue.port';
import { GenerationInputsService } from '~/modules/generations/application/services/generation-inputs.service';
import { GenerationScenariosService } from '~/modules/generations/application/services/generation-scenarios.service';
import {
  toStoredImageKey,
  toStoredInputsPrefix,
} from '~/modules/generations/domain/rules/stored-input.rule';
import { toGenerationName } from '~/modules/generations/domain/rules/generation-name.rule';
import { buildInputImageName } from '~/modules/generations/domain/rules/image-file.rule';
import type {
  GenerationRequestsType,
  StoredGenerationInputType,
  StoredImageType,
  UploadedImageType,
} from '~/modules/generations/domain/types/generation-input.type';

/** Изображение формы на пути в хранилище: что записать и как — файл с компьютера или копия фото галереи. */
interface StoredUploadType {
  stored: StoredImageType;
  write: () => Promise<void>;
}

/**
 * Ставит генерацию в очередь: проверяет вход, раскладывает на задачи и отвечает сразу.
 * Выполнит её GenerationRunnerService, когда до неё дойдёт очередь; ход виден в потоке событий.
 */
@Injectable()
export class StartGenerationUseCase {
  private readonly logger = new Logger('Generations');

  constructor(
    @Inject(INTEGRATION_SECRETS_PORT)
    private readonly secrets: IIntegrationSecretsPort,
    @Inject(GENERATION_JOBS_STORE_PORT)
    private readonly jobs: IGenerationJobsStorePort,
    @Inject(GENERATION_QUEUE_PORT)
    private readonly queue: IGenerationQueuePort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly inputs: GenerationInputsService,
    private readonly scenarios: GenerationScenariosService,
    private readonly checkUserActive: CheckUserActiveUseCase,
  ) {}

  async execute<W extends GenerationWorkflowType>(
    owner: AuthUserType,
    workflow: W,
    request: GenerationRequestsType[W],
  ): Promise<GenerationJobType> {
    if (
      'model' in request &&
      request.model !== undefined &&
      !GENERATION_MODEL_OPTIONS[workflow].some(({ nodeModel }) => nodeModel === request.model)
    ) {
      throw new BadRequestException('Эта версия модели недоступна для выбранного сценария');
    }
    await this.checkCanStart(owner);

    const id = randomUUID();
    const { input, uploads } = await this.toStoredInput(id, workflow, request);

    return this.enqueue(owner, workflow, id, input, uploads);
  }

  /** Генерация, чей вход уже в хранилище, — перезапуск задачи другой генерации. */
  async executeStored(
    owner: AuthUserType,
    workflow: GenerationWorkflowType,
    input: StoredGenerationInputType,
  ): Promise<GenerationJobType> {
    await this.checkCanStart(owner);

    return this.enqueue(owner, workflow, randomUUID(), input, []);
  }

  /** Дешёвые проверки — до чтения наборов и загрузки файлов; окончательно владельца сверит хранилище. */
  private async checkCanStart(owner: AuthUserType): Promise<void> {
    // ключ нужен всем сценариям: без него ComfyUI не пустит ни к API-узлам, ни в Cloud
    if (!(await this.secrets.get('comfyui'))) throw createApiKeyMissingError();
    if ((await this.jobs.findActiveByOwner(owner.id)).length > 0) throw createOwnerBusyError();
    if (!(await this.queue.isAvailable())) throw createQueueUnavailableError();
  }

  private async enqueue(
    owner: AuthUserType,
    workflow: GenerationWorkflowType,
    id: string,
    input: StoredGenerationInputType,
    uploads: StoredUploadType[],
  ): Promise<GenerationJobType> {
    const plan = await this.scenarios.prepare(workflow, input);
    if (plan.items.length > MAX_GENERATION_ITEMS) throw createTooManyItemsError(plan.items.length);

    // изображения формы ждут запуска в хранилище, а потом остаются с генерацией для истории
    await Promise.all(uploads.map(({ write }) => write()));

    const createdAt = new Date();
    const created = await this.jobs.create({
      id,
      name: toGenerationName(owner.login, createdAt),
      workflow,
      ownerId: owner.id,
      ownerLogin: owner.login,
      input,
      resultsSet: plan.resultsSet,
      items: plan.items,
      createdAt,
    });
    if (created === 'owner-busy') {
      await this.discardUploads(id, uploads);
      throw createOwnerBusyError();
    }

    // Пока шли проверки и загрузка файлов, администратор мог заблокировать владельца: его остановка
    // генераций прошла раньше, чем появилась эта. Перепроверяем уже после записи — позже её увидит остановка
    if (!(await this.checkUserActive.execute(owner))) {
      await this.jobs.closeQueued(id, { status: 'stopped', error: null, finishedAt: new Date() });
      await this.discardUploads(id, uploads);
      throw new ForbiddenException(GENERATIONS_MESSAGES.ownerDisabled);
    }

    try {
      await this.queue.enqueue(id);
    } catch (error) {
      // в очередь не попала — генерация остаётся в истории упавшей, владелец может запустить снова
      await this.jobs.closeQueued(id, {
        status: 'failed',
        error: toGenerationError(error),
        finishedAt: new Date(),
      });
      await this.discardUploads(id, uploads);
      throw error;
    }

    const job = (await this.jobs.findById(id))!;
    this.logger.log(
      `Генерация «${GENERATION_WORKFLOW_TITLES[workflow]}» в очереди (${owner.login}): ` +
        `задач ${job.items.length}, место ${job.queuePosition}`,
    );

    return toGenerationJob(job, owner);
  }

  /**
   * Изображения формы → проверенные изображения с ключами в хранилище. Каждое — файл с компьютера
   * или фото галереи (его ID): фото копируется к генерации, как загруженный файл, — история не зависит
   * от того, что потом станет с галереей. Остальные поля — как пришли.
   */
  private async toStoredInput(
    jobId: string,
    workflow: GenerationWorkflowType,
    request: GenerationRequestsType[GenerationWorkflowType],
  ): Promise<{ input: StoredGenerationInputType; uploads: StoredUploadType[] }> {
    /** Изображение поля формы; null — его нет, а оно необязательно. */
    const toUpload = async (
      file: UploadedImageType | undefined,
      galleryPhotoId: string | undefined,
      missingMessage: string | null,
    ): Promise<StoredUploadType | null> => {
      if (galleryPhotoId) {
        const photo = await this.inputs.requireGalleryImage(galleryPhotoId);
        const fileName = buildInputImageName(photo.mimeType);
        const key = toStoredImageKey(jobId, fileName);

        return {
          stored: {
            key,
            fileName,
            originalName: photo.name,
            sourceFolder: photo.sourceFolder,
            mimeType: photo.mimeType,
            size: photo.size,
          },
          write: () => this.storage.copy(photo.storageKey, key),
        };
      }
      if (!file && missingMessage === null) return null;

      const image = this.inputs.requireImage(file, missingMessage ?? '');
      const key = toStoredImageKey(jobId, image.fileName);

      return {
        stored: {
          key,
          fileName: image.fileName,
          originalName: file!.originalName,
          mimeType: image.mimeType,
          size: image.data.length,
        },
        write: () => this.storage.put(key, image.data, image.mimeType),
      };
    };

    switch (workflow) {
      case 'nbp-covers':
      case 'gpt-covers':
      case 'seedream-covers': {
        const { baseImage, baseImagePhotoId, ...fields } =
          request as GenerationRequestsType['nbp-covers'];
        const base = (await toUpload(
          baseImage,
          baseImagePhotoId,
          GENERATIONS_MESSAGES.baseImageRequired,
        ))!;

        return { input: { ...fields, baseImage: base.stored }, uploads: [base] };
      }
      case 'nbp-funnel': {
        const { firstImage, secondImage, image1PhotoId, image2PhotoId, ...fields } =
          request as GenerationRequestsType['nbp-funnel'];
        const first = (await toUpload(
          firstImage,
          image1PhotoId,
          GENERATIONS_MESSAGES.firstImageRequired,
        ))!;
        const second = await toUpload(secondImage, image2PhotoId, null);

        return {
          input: { ...fields, firstImage: first.stored, secondImage: second?.stored ?? null },
          uploads: second ? [first, second] : [first],
        };
      }
      default:
        return { input: request as StoredGenerationInputType, uploads: [] };
    }
  }

  private async discardUploads(jobId: string, uploads: StoredUploadType[]): Promise<void> {
    if (uploads.length === 0) return;

    await this.storage
      .deleteByPrefix(toStoredInputsPrefix(jobId))
      .catch((error: unknown) =>
        this.logger.warn(`Не удалось удалить изображения генерации ${jobId}`, error),
      );
  }
}
