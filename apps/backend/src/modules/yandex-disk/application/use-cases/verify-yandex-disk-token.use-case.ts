import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { YANDEX_DISK_MESSAGES } from '~/modules/yandex-disk/application/constants/yandex-disk-messages';
import {
  type IYandexDiskPort,
  YANDEX_DISK_PORT,
} from '~/modules/yandex-disk/application/ports/yandex-disk.port';
import { DiskError } from '~/modules/yandex-disk/domain/errors/disk.error';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/**
 * Годится ли токен Яндекс Диска — перед тем как администратор сохранит его в «Настройках»: им создаётся
 * папка ai_photo_studio и читается её содержимое. Не принят или без нужных прав — 400; Диск не ответил — 503.
 */
@Injectable()
export class VerifyYandexDiskTokenUseCase {
  constructor(
    @Inject(YANDEX_DISK_PORT)
    private readonly disk: IYandexDiskPort,
  ) {}

  async execute(token: string): Promise<void> {
    try {
      await this.disk.verifyToken(token);
    } catch (error) {
      if (!(error instanceof DiskError)) throw error;

      const rejected = error.code === 'token-invalid' || error.code === 'forbidden';
      throw new ErrorWithDetails({
        status: rejected ? HttpStatus.BAD_REQUEST : HttpStatus.SERVICE_UNAVAILABLE,
        message: error.message,
        details: [
          rejected
            ? YANDEX_DISK_MESSAGES.tokenRejectedDetails
            : YANDEX_DISK_MESSAGES.tokenCheckFailedDetails,
          error.details,
        ]
          .filter(Boolean)
          .join('\n'),
      });
    }
  }
}
