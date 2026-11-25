import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LogoRunLocksService } from '~/modules/logo-overlay/application/services/logo-run-locks.service';

const MINUTE = 60_000;

describe('LogoRunLocksService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Должен давать пользователю один идущий запуск, а другим — свои', () => {
    const locks = new LogoRunLocksService();

    expect(locks.acquire('maria', 'run-1')).toBe(true);
    expect(locks.acquire('maria', 'run-2')).toBe(false);
    // свой запуск — продлевается, у другого пользователя — свой
    expect(locks.acquire('maria', 'run-1')).toBe(true);
    expect(locks.acquire('ivan', 'run-3')).toBe(true);
  });

  it('Должен освобождать запуск по «готово» или удалению — у кого бы он ни шёл', () => {
    const locks = new LogoRunLocksService();
    locks.acquire('maria', 'run-1');

    locks.release('run-1');

    expect(locks.acquire('maria', 'run-2')).toBe(true);
  });

  it('Должен сам освобождать запуск через 2 минуты без новых фото', () => {
    const locks = new LogoRunLocksService();
    locks.acquire('maria', 'run-1');

    vi.advanceTimersByTime(MINUTE + 30_000);
    locks.touch('maria', 'run-1');
    vi.advanceTimersByTime(MINUTE + 30_000);
    // фото обработалось полторы минуты назад — запуск ещё идёт
    expect(locks.acquire('maria', 'run-2')).toBe(false);

    vi.advanceTimersByTime(MINUTE);
    expect(locks.acquire('maria', 'run-2')).toBe(true);
  });

  it('Должен не занимать запуск заново, если фото дообрабатываются уже после отмены', () => {
    const locks = new LogoRunLocksService();
    locks.acquire('maria', 'run-1');
    locks.release('run-1');

    locks.touch('maria', 'run-1');

    expect(locks.acquire('maria', 'run-2')).toBe(true);
  });

  it('Должен дождаться текущей части при отмене и блокировать новый запуск до её завершения', async () => {
    const locks = new LogoRunLocksService();
    const batch = locks.beginBatch('maria', 'run-1')!;
    const release = locks.release('run-1');

    vi.advanceTimersByTime(3 * MINUTE);
    expect(batch.isClosing()).toBe(true);
    expect(locks.acquire('maria', 'run-2')).toBe(false);
    expect(locks.beginBatch('maria', 'run-1')).toBeNull();

    batch.end();
    await release;
    expect(locks.acquire('maria', 'run-2')).toBe(true);
  });
});
