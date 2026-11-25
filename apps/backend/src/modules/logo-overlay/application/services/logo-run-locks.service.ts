import { Injectable } from '@nestjs/common';
import { LOGO_RUN_IDLE_MINUTES } from 'constants/logo-overlay';
import type { SvgOverlayType } from '../ports/logo-overlay.port';

const IDLE_MS = LOGO_RUN_IDLE_MINUTES * 60_000;

interface ActiveRunType {
  runId: string;
  expiry?: NodeJS.Timeout;
  svg?: SvgOverlayType;
  batch?: Promise<void>;
  closing?: boolean;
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
    const current = this.active.get(userId);
    if (current && (current.runId !== runId || current.batch || current.closing)) return false;

    if (!current) this.active.set(userId, { runId });
    this.touch(userId, runId);
    return true;
  }

  touch(userId: string, runId: string): void {
    const current = this.active.get(userId);
    if (current?.runId !== runId || current.batch || current.closing) return;

    clearTimeout(current.expiry);
    current.expiry = setTimeout(() => this.active.delete(userId), IDLE_MS).unref();
  }

  setSvg(userId: string, runId: string, svg: SvgOverlayType): boolean {
    const current = this.active.get(userId);
    if (current?.runId !== runId || current.closing) return false;

    current.svg = svg;
    this.touch(userId, runId);
    return true;
  }

  hasSvg(userId: string, runId: string): boolean {
    const current = this.active.get(userId);
    return current?.runId === runId && current.svg !== undefined;
  }

  beginBatch(userId: string, runId: string) {
    if (!this.acquire(userId, runId)) return null;

    const current = this.active.get(userId)!;
    clearTimeout(current.expiry);
    let resolve!: () => void;
    current.batch = new Promise<void>((done) => {
      resolve = done;
    });

    return {
      svg: current.svg,
      isClosing: () => current.closing === true,
      end: () => {
        current.batch = undefined;
        this.touch(userId, runId);
        resolve();
      },
    };
  }

  /** Уже обрабатываемое фото сохраняется, а следующая часть ждёт освобождения запуска. */
  async release(runId: string): Promise<void> {
    for (const [userId, current] of this.active) {
      if (current.runId !== runId) continue;
      current.closing = true;
      clearTimeout(current.expiry);
      if (current.batch) await current.batch;
      if (this.active.get(userId) === current) this.active.delete(userId);
      return;
    }
  }
}
