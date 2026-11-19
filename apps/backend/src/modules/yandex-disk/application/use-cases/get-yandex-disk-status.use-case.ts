import { Inject, Injectable } from '@nestjs/common';
import type { YandexDiskStatusType } from 'types/yandex-disk';
import {
  type IYandexDiskPort,
  YANDEX_DISK_PORT,
} from '~/modules/yandex-disk/application/ports/yandex-disk.port';

/**
 * Подключён ли Яндекс Диск — задан ли токен в «Настройках». Его проверяют при сохранении, а отозванный
 * позже виден сразу при выгрузке: она создаёт папку прямо на запросе.
 */
@Injectable()
export class GetYandexDiskStatusUseCase {
  constructor(
    @Inject(YANDEX_DISK_PORT)
    private readonly disk: IYandexDiskPort,
  ) {}

  async execute(): Promise<YandexDiskStatusType> {
    return { configured: await this.disk.isConfigured() };
  }
}
