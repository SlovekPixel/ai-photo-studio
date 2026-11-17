import { posix } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { Inject, Injectable } from '@nestjs/common';
import { GENERATION_CONCURRENCY } from 'constants/generations';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { GENERATIONS_MESSAGES } from '~/modules/generations/application/constants/generations-messages';
import { createComfyError } from '~/modules/generations/application/errors/generations-errors';
import {
  COMFY_CLOUD_PORT,
  type IComfyCloudPort,
} from '~/modules/generations/application/ports/comfy-cloud.port';
import type { GenerationRunContextType } from '~/modules/generations/application/scenarios/generation-scenario.type';
import type { SourcePhotoType } from '~/modules/generations/application/services/generation-inputs.service';
import { runWithConcurrency } from '~/modules/generations/application/services/run-with-concurrency';
import { waitForPrompt } from '~/modules/generations/application/services/wait-for-prompt';
import { extractPrimaryOutputFile } from '~/modules/generations/domain/rules/comfy-failure.rule';
import type {
  ComfyImageUploadType,
  ComfyWorkflowType,
} from '~/modules/generations/domain/types/comfy.type';
import type { StoredImageType } from '~/modules/generations/domain/types/generation-input.type';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/** Изображение для загрузки в Cloud. По key одинаковые загрузки одной генерации склеиваются. */
export interface CloudImageSourceType {
  key: string;
  load: () => Promise<ComfyImageUploadType>;
}

/** Одна задача Cloud: загрузить изображения, выполнить workflow, скачать и сохранить результат. */
export interface CloudTaskType {
  index: number;
  images: CloudImageSourceType[];
  build: (imageNames: string[]) => ComfyWorkflowType;
  saveNodeId: string;
  /** Путь результата внутри папки генерации: «IMG_01.jpg» или «IMG_01/IMG_02_00001_.png». */
  resultName: string;
}

/**
 * Генерации через Comfy Cloud: по GENERATION_CONCURRENCY задач сразу, как ThreadPoolExecutor
 * в Python-версии. Ошибка задачи не мешает остальным, если только она не общая (ключ, кредиты, доступность).
 */
@Injectable()
export class CloudTaskService {
  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    private readonly config: IValidatedConfigPort,
    @Inject(COMFY_CLOUD_PORT)
    private readonly cloud: IComfyCloudPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
  ) {}

  /**
   * Фото набора или результат генерации (у правки): читается из хранилища, только когда до него дошла очередь.
   * Имя в Comfy — последняя часть пути: результат адаптива лежит в подпапке.
   */
  photo(photo: Pick<SourcePhotoType, 'name' | 'storageKey' | 'mimeType'>): CloudImageSourceType {
    return {
      key: photo.storageKey,
      load: async () => ({
        fileName: posix.basename(photo.name),
        mimeType: photo.mimeType,
        data: await this.read(photo.storageKey),
      }),
    };
  }

  /** Изображение из формы, отложенное в хранилище до запуска. */
  storedImage(image: StoredImageType): CloudImageSourceType {
    return {
      key: image.key,
      load: async () => ({
        fileName: image.fileName,
        mimeType: image.mimeType,
        data: await this.read(image.key),
      }),
    };
  }

  async runAll(tasks: CloudTaskType[], context: GenerationRunContextType): Promise<void> {
    const upload = this.createUploader(context);

    await runWithConcurrency(tasks, GENERATION_CONCURRENCY, context.canStartNext, (task) =>
      this.runTask(task, upload, context),
    );
  }

  private async read(key: string): Promise<Buffer> {
    const content = await this.storage.read(key);
    if (!content)
      throw new ErrorWithDetails({ message: GENERATIONS_MESSAGES.sourceMissing, details: key });

    return buffer(content);
  }

  private async runTask(
    task: CloudTaskType,
    upload: (source: CloudImageSourceType) => Promise<string>,
    context: GenerationRunContextType,
  ): Promise<void> {
    const indexes = [task.index];

    try {
      await context.setStatus(indexes, 'uploading');
      const imageNames = await Promise.all(task.images.map(upload));

      const promptId = await this.cloud.submit(task.build(imageNames), context.signal);
      await context.setStatus(indexes, 'queued');

      const result = await waitForPrompt(this.cloud, promptId, {
        timeoutMs: this.config.get('COMFYUI_WORKFLOW_TIMEOUT'),
        pollIntervalMs: this.config.get('COMFYUI_POLL_INTERVAL'),
        signal: context.signal,
        initialPhase: 'queued',
        onPhase: (phase) => context.setStatus(indexes, phase),
      });
      await context.setStatus(indexes, 'saving');

      const file = extractPrimaryOutputFile(result, task.saveNodeId);
      if (!file) throw createComfyError('empty-result', `Узел ${task.saveNodeId} не вернул файл`);

      const data = await this.cloud.download(file, context.signal);
      if (data.length === 0)
        throw createComfyError('empty-result', 'Comfy Cloud вернул пустой файл');

      await context.saveResult(task.index, task.resultName, data);
      await context.setStatus(indexes, 'done');
    } catch (error) {
      await context.fail(indexes, error);
    }
  }

  /**
   * Одно и то же изображение (базовое в обложках, фото набора в адаптиве) грузится один раз
   * на генерацию. Неудачная загрузка забывается — следующая задача попробует снова.
   */
  private createUploader(context: GenerationRunContextType) {
    const uploads = new Map<string, Promise<string>>();

    return (source: CloudImageSourceType): Promise<string> => {
      const cached = uploads.get(source.key);
      if (cached) return cached;

      const upload = source
        .load()
        .then((image) => this.cloud.uploadImage(image, context.signal))
        .catch((error: unknown) => {
          uploads.delete(source.key);
          throw error;
        });
      uploads.set(source.key, upload);

      return upload;
    };
  }
}
