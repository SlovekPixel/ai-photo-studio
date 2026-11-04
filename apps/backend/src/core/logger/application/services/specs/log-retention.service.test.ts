import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';
import type { ILogStorePort } from '~/core/logger/application/ports/log-store.port';
import { LogRetentionService } from '~/core/logger/application/services/log-retention.service';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const HOUR = 3_600_000;
const NOW = Date.parse('2026-10-25T12:00:00.000Z');

describe('LogRetentionService', () => {
  const store = mock<ILogStorePort>();
  let service: LogRetentionService;

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    store.deleteOlderThan.mockReset().mockResolvedValue(0);
    service = new LogRetentionService(store, createConfigStub());
  });

  afterEach(() => {
    service.onModuleDestroy();
    vi.useRealTimers();
  });

  it('Должен удалять записи старше 24 часов сразу при старте', () => {
    service.onModuleInit();

    expect(store.deleteOlderThan).toHaveBeenCalledWith(new Date(NOW - 24 * HOUR));
  });

  it('Должен повторять ротацию каждый час', async () => {
    service.onModuleInit();

    await vi.advanceTimersByTimeAsync(HOUR);

    expect(store.deleteOlderThan).toHaveBeenCalledTimes(2);
    expect(store.deleteOlderThan).toHaveBeenLastCalledWith(new Date(NOW + HOUR - 24 * HOUR));
  });

  it('Должен переживать ошибку хранилища', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    store.deleteOlderThan.mockRejectedValue(new Error('locked'));

    await expect(service.removeExpired()).resolves.toBe(0);
    expect(logError).toHaveBeenCalledWith('Не удалось очистить журнал', expect.any(String));

    logError.mockRestore();
  });
});
