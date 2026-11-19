import { Inject, Injectable } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import type { DiskUploadsListType } from 'types/yandex-disk';
import {
  UPLOADS_LIST_LIMIT,
  UPLOADS_LIST_PERIOD_MS,
} from '~/modules/yandex-disk/application/constants/disk-upload-limits';
import { toDiskUpload } from '~/modules/yandex-disk/application/mappers/disk-upload.mapper';
import {
  DISK_UPLOADS_REPOSITORY_PORT,
  type IDiskUploadsRepositoryPort,
} from '~/modules/yandex-disk/application/ports/disk-uploads-repository.port';

/** Свои выгрузки за сутки, новые первыми: по ним сайт показывает ход — и после перезагрузки страницы. */
@Injectable()
export class GetDiskUploadsUseCase {
  constructor(
    @Inject(DISK_UPLOADS_REPOSITORY_PORT)
    private readonly uploads: IDiskUploadsRepositoryPort,
  ) {}

  async execute(owner: AuthUserType): Promise<DiskUploadsListType> {
    const since = new Date(Date.now() - UPLOADS_LIST_PERIOD_MS);
    const uploads = await this.uploads.findByOwner(owner.id, since, UPLOADS_LIST_LIMIT);

    return { items: uploads.map(toDiskUpload) };
  }
}
