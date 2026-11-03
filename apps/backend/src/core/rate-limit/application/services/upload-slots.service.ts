import { Injectable } from '@nestjs/common';
import { UPLOADS_PER_USER_LIMIT } from '~/core/rate-limit/application/constants/rate-limit';

/**
 * Сколько запросов с файлами у каждого пользователя идёт прямо сейчас. Без порта, в отличие от прочего
 * состояния: считаются тела, которые держит в памяти именно этот процесс, — делить счётчик между инстансами незачем.
 */
@Injectable()
export class UploadSlotsService {
  private readonly active = new Map<string, number>();

  /** Освобождение слота (повторный вызов ничего не делает) или null — все слоты пользователя заняты. */
  tryAcquire(userId: string): (() => void) | null {
    const taken = this.active.get(userId) ?? 0;
    if (taken >= UPLOADS_PER_USER_LIMIT) return null;

    this.active.set(userId, taken + 1);
    let released = false;

    return () => {
      if (released) return;
      released = true;

      const left = (this.active.get(userId) ?? 1) - 1;
      if (left > 0) this.active.set(userId, left);
      else this.active.delete(userId);
    };
  }
}
