import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IpBlockService } from '~/core/auth/application/services/ip-block.service';
import { InMemoryIpFailuresStoreAdapter } from '~/core/auth/infrastructure/adapters/in-memory-ip-failures-store.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

const MINUTE = 60_000;
const IP = '10.0.0.1';
const REASON = 'Неверный логин или пароль';

describe('IpBlockService', () => {
  let store: InMemoryIpFailuresStoreAdapter;
  let service: IpBlockService;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    store = new InMemoryIpFailuresStoreAdapter();
    service = new IpBlockService(store, createConfigStub());
  });

  afterEach(() => {
    service.onModuleDestroy();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Должен считать попытки и блокировать IP на 10 минут после третьей', async () => {
    await expect(service.registerFailure(IP, REASON)).resolves.toEqual({
      failures: 1,
      maxFailures: 3,
      blockedUntil: null,
    });
    await service.registerFailure(IP, REASON);
    const third = await service.registerFailure(IP, REASON);

    expect(third.blockedUntil).toEqual(new Date(Date.now() + 10 * MINUTE));
    await expect(service.getBlockedUntil(IP)).resolves.toEqual(third.blockedUntil);

    vi.advanceTimersByTime(10 * MINUTE);
    await expect(service.getBlockedUntil(IP)).resolves.toBeNull();
  });

  it('Должен писать блокировку в журнал с IP и причиной', async () => {
    for (let attempt = 0; attempt < 3; attempt++) await service.registerFailure(IP, REASON);

    expect(Logger.prototype.warn).toHaveBeenCalledWith(`IP ${IP} заблокирован на 10 мин.`, {
      ip: IP,
      comment: `Неудачных попыток: 3, последняя — ${REASON}`,
    });
  });

  it('Должен не блокировать другие IP', async () => {
    for (let attempt = 0; attempt < 3; attempt++) await service.registerFailure(IP, REASON);

    await expect(service.getBlockedUntil('10.0.0.2')).resolves.toBeNull();
  });

  it('Должен обнулять счётчик после успешного входа', async () => {
    await service.registerFailure(IP, REASON);
    await service.registerFailure(IP, REASON);
    await service.reset(IP);

    await expect(service.registerFailure(IP, REASON)).resolves.toMatchObject({
      failures: 1,
      blockedUntil: null,
    });
  });

  it('Должен периодически удалять устаревшие счётчики', async () => {
    service.onModuleInit();
    await service.registerFailure(IP, REASON);

    await vi.advanceTimersByTimeAsync(11 * MINUTE);

    await expect(store.find(IP)).resolves.toBeNull();
  });
});
