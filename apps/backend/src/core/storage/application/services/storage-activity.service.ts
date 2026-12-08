import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';

@Injectable()
export class StorageActivityService {
  private mutations = 0;
  private switching = false;
  private revision = 0;

  get storageRevision(): number {
    return this.revision;
  }

  connectionChanged(): void {
    this.revision++;
  }

  /** Учитывает всю операцию, в том числе изменения описи в SQLite. */
  beginMutation(): () => void {
    if (this.switching)
      throw new ServiceUnavailableException('Идёт смена S3-бакета. Повторите операцию позже');
    this.mutations++;
    return () => {
      this.mutations--;
    };
  }

  beginSwitch(): () => void {
    if (this.mutations > 0)
      throw new ConflictException(
        'Дождитесь окончания операций с фотографиями и повторите смену бакета',
      );
    this.switching = true;
    return () => {
      this.switching = false;
    };
  }
}
