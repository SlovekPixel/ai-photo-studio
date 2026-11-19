import { buffer } from 'node:stream/consumers';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  FILE_STORAGE_PORT,
  type IFileStoragePort,
} from '~/core/storage/application/ports/file-storage.port';
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import type { ResultFileRecordType } from '~/modules/gallery/domain/types/result-run.type';
import {
  FILES_CONCURRENCY,
  MAX_ACTIVE_UPLOADS,
  MAX_FAILURES_KEPT,
  MAX_NAME_ATTEMPTS,
  RETRY_DELAYS_MS,
  UPLOADS_RETENTION_MS,
} from '~/modules/yandex-disk/application/constants/disk-upload-limits';
import { YANDEX_DISK_MESSAGES } from '~/modules/yandex-disk/application/constants/yandex-disk-messages';
import {
  createDiskError,
  toDiskUploadError,
} from '~/modules/yandex-disk/application/errors/yandex-disk-errors';
import {
  DISK_UPLOADS_REPOSITORY_PORT,
  type IDiskUploadsRepositoryPort,
} from '~/modules/yandex-disk/application/ports/disk-uploads-repository.port';
import {
  type IYandexDiskPort,
  YANDEX_DISK_PORT,
} from '~/modules/yandex-disk/application/ports/yandex-disk.port';
import { DiskFolders } from '~/modules/yandex-disk/application/services/disk-folders';
import { DiskError } from '~/modules/yandex-disk/domain/errors/disk.error';
import {
  pickFreeName,
  splitResultPath,
  toDiskFolderPath,
  toNameKey,
} from '~/modules/yandex-disk/domain/rules/disk-path.rule';
import type {
  DiskUploadErrorRecordType,
  DiskUploadRecordType,
} from '~/modules/yandex-disk/domain/types/disk-upload.type';
import { runWithConcurrency } from '~/shared/utils/run-with-concurrency';
import { describeError } from '~/shared/utils/network-error';

/** Пауза, которую прерывает остановка сервера. */
const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);

    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

/**
 * Выгружает результаты генераций на Яндекс Диск в фоне: не больше MAX_ACTIVE_UPLOADS выгрузок сразу,
 * в каждой — по FILES_CONCURRENCY фото. Файл из хранилища уходит на Диск под своим путём в папке генерации;
 * занятое имя получает номер повтора. Сбой, который проходит сам, повторяется; после ошибки, с которой
 * упадут и остальные фото (токен, место), выгрузка прерывается. Ход — в БД: сайт показывает его по запросу.
 */
@Injectable()
export class DiskUploadRunnerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('YandexDisk');
  private readonly waiting: string[] = [];
  private readonly active = new Map<string, Promise<void>>();
  /** Остановка сервера: идущие запросы обрываются, записи остаются running — их закроет recover(). */
  private readonly controller = new AbortController();

  constructor(
    @Inject(DISK_UPLOADS_REPOSITORY_PORT)
    private readonly uploads: IDiskUploadsRepositoryPort,
    @Inject(YANDEX_DISK_PORT)
    private readonly disk: IYandexDiskPort,
    @Inject(FILE_STORAGE_PORT)
    private readonly storage: IFileStoragePort,
    private readonly pickFiles: PickResultRunFilesUseCase,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.recover();
  }

  /** В конец очереди: начнётся, когда освободится место. */
  enqueue(uploadId: string): void {
    this.waiting.push(uploadId);
    this.pump();
  }

  /** Ждёт, пока выгрузка закончится, — для тестов. */
  async waitFor(uploadId: string): Promise<void> {
    for (;;) {
      const run = this.active.get(uploadId);
      if (run) return run;
      if (!this.waiting.includes(uploadId)) return;

      await Promise.race(this.active.values());
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.waiting.length = 0;
    this.controller.abort();
    await Promise.allSettled(this.active.values());
  }

  private pump(): void {
    while (
      this.active.size < MAX_ACTIVE_UPLOADS &&
      this.waiting.length > 0 &&
      !this.controller.signal.aborted
    ) {
      const uploadId = this.waiting.shift()!;
      const run = this.run(uploadId)
        .catch((error: unknown) =>
          // запись в БД не удалась — выгрузка останется running до рестарта, а он её закроет
          this.logger.error(
            `Выгрузка ${uploadId} на Яндекс Диск сломалась: ${describeError(error)}`,
          ),
        )
        .finally(() => {
          this.active.delete(uploadId);
          this.pump();
        });
      this.active.set(uploadId, run);
    }
  }

  private async run(uploadId: string): Promise<void> {
    if (!(await this.uploads.start(uploadId))) return;

    const upload = await this.uploads.findById(uploadId);
    if (!upload) return;

    const { signal } = this.controller;
    // ошибка, с которой упадут и остальные фото: новые после неё не начинаются
    const stop: { fatal: DiskError | null } = { fatal: null };

    try {
      // генерацию или выбранные результаты могли удалить, пока выгрузка ждала очереди
      const { files, missingIds } = await this.pickFiles.execute(
        upload.setId,
        upload.runId,
        upload.fileIds,
      );
      if (missingIds.length > 0)
        await this.uploads.addProgress(
          upload.id,
          {
            failed: missingIds.length,
            failure: { name: '', message: YANDEX_DISK_MESSAGES.resultsDeleted(missingIds.length) },
          },
          MAX_FAILURES_KEPT,
        );

      const folderPath = toDiskFolderPath(upload.folder);
      const folders = new DiskFolders(this.disk, (action) => this.withRetries(action), signal);

      await runWithConcurrency(
        files,
        FILES_CONCURRENCY,
        () => !stop.fatal && !signal.aborted,
        async (file) => {
          try {
            await this.uploadFile(file, folderPath, folders);
            await this.uploads.addProgress(upload.id, { uploaded: 1 }, MAX_FAILURES_KEPT);
          } catch (error) {
            if (signal.aborted) return;
            if (error instanceof DiskError && error.isFatal) {
              stop.fatal ??= error;
              return;
            }

            await this.uploads.addProgress(
              upload.id,
              { failed: 1, failure: { name: file.name, message: describeError(error) } },
              MAX_FAILURES_KEPT,
            );
          }
        },
      );
    } catch (error) {
      if (signal.aborted) return;
      await this.close(upload, toDiskUploadError(error));

      return;
    }

    if (signal.aborted) return;
    await this.close(upload, stop.fatal && toDiskUploadError(stop.fatal));
  }

  private async uploadFile(
    file: ResultFileRecordType,
    folderPath: string,
    folders: DiskFolders,
  ): Promise<void> {
    // подпапки генерации (адаптив воронки) повторяются на Диске
    const { dir, base } = splitResultPath(file.name);
    const target = dir ? `${folderPath}/${dir}` : folderPath;
    const taken = await folders.takenNames(target);
    const content = await this.read(file.storageKey);

    for (let attempt = 0; attempt < MAX_NAME_ATTEMPTS; attempt++) {
      const name = pickFreeName(base, taken);
      // имя занято сразу: соседнее фото этой же выгрузки его уже не возьмёт
      taken.add(toNameKey(name));

      const result = await this.withRetries(() =>
        this.disk.upload(`${target}/${name}`, content, this.controller.signal),
      );
      // иначе имя только что заняла другая выгрузка в ту же папку — берём следующее
      if (result === 'uploaded') return;
    }

    throw createDiskError(
      'request-failed',
      `Имена «${base}» с номерами до ${MAX_NAME_ATTEMPTS} заняты`,
    );
  }

  private async read(storageKey: string): Promise<Buffer> {
    const content = await this.storage.read(storageKey);
    if (!content) throw new Error(YANDEX_DISK_MESSAGES.storageFileMissing);

    return buffer(content);
  }

  /** Сбой, который проходит сам, повторяется после паузы; кончились паузы — ошибка уходит дальше. */
  private async withRetries<T>(action: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await action();
      } catch (error) {
        const delay = RETRY_DELAYS_MS[attempt];
        if (!(error instanceof DiskError) || !error.isRetryable || delay === undefined) throw error;

        await sleep(delay, this.controller.signal);
      }
    }
  }

  private async close(
    upload: DiskUploadRecordType,
    error: DiskUploadErrorRecordType | null,
  ): Promise<void> {
    await this.uploads.finish(upload.id, {
      status: error ? 'failed' : 'done',
      error,
      finishedAt: new Date(),
    });

    const finished = await this.uploads.findById(upload.id);
    const summary = finished
      ? `выгружено ${finished.uploaded} из ${finished.total}, не выгружено ${finished.failed}`
      : 'запись удалена';
    const title = `Выгрузка на Яндекс Диск «${upload.folder}» (${upload.ownerLogin})`;

    if (error) this.logger.warn(`${title} прервана: ${error.message}; ${summary}`);
    else this.logger.log(`${title} закончена: ${summary}`);
  }

  /** Прерванные рестартом — прерваны; ждавшие очереди — снова в очереди. Старые записи — прочь. */
  private async recover(): Promise<void> {
    await this.uploads.deleteFinishedBefore(new Date(Date.now() - UPLOADS_RETENTION_MS));

    const interrupted = await this.uploads.findByStatus(['running']);
    for (const { id } of interrupted)
      await this.uploads.finish(id, {
        status: 'failed',
        error: {
          message: YANDEX_DISK_MESSAGES.interruptedByRestart,
          details: YANDEX_DISK_MESSAGES.interruptedByRestartDetails,
        },
        finishedAt: new Date(),
      });
    if (interrupted.length > 0)
      this.logger.warn(
        `Прервано перезапуском сервера выгрузок на Яндекс Диск: ${interrupted.length}`,
      );

    for (const { id } of await this.uploads.findByStatus(['queued'])) this.enqueue(id);
  }
}
