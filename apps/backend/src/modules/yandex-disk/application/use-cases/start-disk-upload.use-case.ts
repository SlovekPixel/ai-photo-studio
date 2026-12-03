import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { YANDEX_DISK_ROOT_FOLDER } from 'constants/yandex-disk';
import type { AuthUserType } from 'types/auth';
import type { DiskUploadType, StartDiskUploadType } from 'types/yandex-disk';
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
import { DiskUploadFilesService } from '~/modules/yandex-disk/application/services/disk-upload-files.service';
import { DiskUploadRunnerService } from '~/modules/yandex-disk/application/services/disk-upload-runner.service';
import { DiskError } from '~/modules/yandex-disk/domain/errors/disk.error';
import { commonFolder } from '~/modules/yandex-disk/domain/rules/disk-path.rule';

/**
 * Выгрузка результатов на Яндекс Диск, в ai_photo_studio/<папка>: генерации — выбранных или всех — или
 * выбранных результатов разных генераций.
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
    private readonly uploadFiles: DiskUploadFilesService,
    private readonly runner: DiskUploadRunnerService,
  ) {}

  async execute(
    owner: AuthUserType,
    { setId, runId, fileIds }: StartDiskUploadType,
  ): Promise<DiskUploadType> {
    if (!(await this.disk.isConfigured())) throw toDiskHttpError(createDiskError('token-missing'));
    // заранее — чтобы не создавать папки на Диске зря; окончательно решает запись выгрузки
    if (await this.uploads.hasActive(owner.id)) throw createOwnerBusyError();

    const picked = fileIds ? [...new Set(fileIds)] : null;
    const target = { setId: setId ?? null, runId: runId ?? null, fileIds: picked };
    const { files, missingIds } = await this.uploadFiles.pick(target);
    // выбранный результат успели удалить — выгрузилось бы не то, что выбрали
    if (missingIds.length > 0) throw new NotFoundException(YANDEX_DISK_MESSAGES.resultNotFound);

    try {
      await this.disk.createFolder(YANDEX_DISK_ROOT_FOLDER);
    } catch (error) {
      throw error instanceof DiskError ? toDiskHttpError(error) : error;
    }

    const created = await this.uploads.create({
      ownerId: owner.id,
      ownerLogin: owner.login,
      ...target,
      fileIds: files.map(({ id }) => id),
      bySource: true,
      folder: commonFolder(files.map(({ folder }) => folder)),
      total: files.length,
    });
    if (created === 'owner-busy') throw createOwnerBusyError();

    this.runner.enqueue(created.id);

    return toDiskUpload(created);
  }
}
