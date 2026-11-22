import { Injectable } from '@nestjs/common';
import { LOGO_RUN_IDLE_MINUTES } from 'constants/logo-overlay';

const IDLE_MS = LOGO_RUN_IDLE_MINUTES * 60_000;

interface ActiveRunType {
  runId: string;
  /** Когда в запуск последний раз пришло или обработалось фото. */
  touchedAt: number;
}

/**
 * Какой запуск у пользователя идёт прямо сейчас — у каждого не больше одного. Запуск идёт с создания и пока
 * в него приходят фото; освобождается по «готово» или отмене (finish), удалением или сам — через 2 минуты
 * без новых фото, если вкладку закрыли посреди обработки. В памяти процесса: фото обрабатывает он же,
 * инстанс бэкенда один, а рестарт обрывает и саму обработку.
 */
@Injectable()
export class LogoRunLocksService {
  private readonly active = new Map<string, ActiveRunType>();

  /** Запуск runId — идущий у пользователя; false — у него идёт другой. Свой — продлевается. */
  acquire(userId: string, runId: string): boolean {
    const now = Date.now();
    const current = this.active.get(userId);
    if (current && current.runId !== runId && now - current.touchedAt < IDLE_MS) return false;

    this.active.set(userId, { runId, touchedAt: now });

    return true;
  }

  /**
   * Фото обработалось — запуск ещё идёт. Только продлевает: часть, которую обрабатывают уже после отмены,
   * запуск заново не займёт.
   */
  touch(userId: string, runId: string): void {
    const current = this.active.get(userId);
    if (current?.runId === runId) current.touchedAt = Date.now();
  }

  /** Запуск закончился, отменён или удалён — у кого бы он ни шёл. */
  release(runId: string): void {
    for (const [userId, current] of this.active)
      if (current.runId === runId) this.active.delete(userId);
  }
}
