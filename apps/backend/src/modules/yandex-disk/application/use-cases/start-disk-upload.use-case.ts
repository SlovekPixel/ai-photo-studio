import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { DiskUploadType, StartDiskUploadType } from 'types/yandex-disk';
import { PickResultRunFilesUseCase } from '~/modules/gallery/application/use-cases/pick-result-run-files.use-case';
import { YANDEX_DISK_MESSAGES } from '~/modules/yandex-disk/application/constants/yandex-disk-messages';
import {
  createDiskError,
  createOwnerBusyError,
  toDiskHttpError,
} from '~/modules/yandex-disk/application/errors/yandex-disk-errors';
import { toDiskUpload } from '~/modules/yandex-disk/application/mappers/disk-upload.mapper';
import {
  DISK_UPLOADS_REPOSITORY_PORT,
  type IDiskUploadsRepositoryPort,
} from '~/modules/yandex-disk/application/ports/disk-uploads-repository.port';
import {
  type IYandexDiskPort,
  YANDEX_DISK_PORT,
} from '~/modules/yandex-disk/application/ports/yandex-disk.port';
import { DiskUploadRunnerService } from '~/modules/yandex-disk/application/services/disk-upload-runner.service';
import { DiskError } from '~/modules/yandex-disk/domain/errors/disk.error';
import { toDiskFolderPath, toFolderChain } from '~/modules/yandex-disk/domain/rules/disk-path.rule';

/**
 * Выгрузка результатов генерации — выбранных или всех — на Яндекс Диск, в ai_photo_studio/<папка>.
 * Может любой вошедший, как и скачать архив, — по одной выгрузке за раз. Папка создаётся прямо на запросе:
 * нет токена, он не принят или Диск недоступен — ответ в том же окне. Сами фото уходят в фоне — ход виден
 * в списке выгрузок.
 */
@Injectable()
export class StartDiskUploadUseCase {
  constructor(
    @Inject(YANDEX_DISK_PORT)
    private readonly disk: IYandexDiskPort,
    @Inject(DISK_UPLOADS_REPOSITORY_PORT)
    private readonly uploads: IDiskUploadsRepositoryPort,
    private readonly pickFiles: PickResultRunFilesUseCase,
    private readonly runner: DiskUploadRunnerService,
  ) {}

  async execute(
    owner: AuthUserType,
    { setId, runId, fileIds, folder }: StartDiskUploadType,
  ): Promise<DiskUploadType> {
    if (!(await this.disk.isConfigured())) throw toDiskHttpError(createDiskError('token-missing'));
    // заранее — чтобы не создавать папки на Диске зря; окончательно решает запись выгрузки
    if (await this.uploads.hasActive(owner.id)) throw createOwnerBusyError();

    const picked = fileIds ? [...new Set(fileIds)] : null;
    const { files, missingIds } = await this.pickFiles.execute(setId, runId, picked);
    // выбранный результат успели удалить — выгрузилось бы не то, что выбрали
    if (missingIds.length > 0) throw new NotFoundException(YANDEX_DISK_MESSAGES.resultNotFound);

    try {
      for (const path of toFolderChain(toDiskFolderPath(folder)))
        await this.disk.createFolder(path);
    } catch (error) {
      throw error instanceof DiskError ? toDiskHttpError(error) : error;
    }

    const created = await this.uploads.create({
      ownerId: owner.id,
      ownerLogin: owner.login,
      setId,
      runId,
      fileIds: picked,
      folder,
      total: files.length,
    });
    if (created === 'owner-busy') throw createOwnerBusyError();

    this.runner.enqueue(created.id);

    return toDiskUpload(created);
  }
}
