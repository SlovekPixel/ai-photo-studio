import { describe, expect, it } from 'vitest';
import {
  addIpFailure,
  isIpBlocked,
  isIpFailuresStale,
} from '~/core/auth/domain/rules/ip-block.rule';

const MINUTE = 60_000;
const policy = { maxFailures: 3, failureWindowMs: 10 * MINUTE, blockDurationMs: 10 * MINUTE };
const IP = '10.0.0.1';

describe('ip-block.rule', () => {
  it('Должен блокировать IP на третьей ошибке в окне', () => {
    const first = addIpFailure(null, IP, 0, policy);
    const second = addIpFailure(first, IP, MINUTE, policy);
    const third = addIpFailure(second, IP, 2 * MINUTE, policy);

    expect(first).toEqual({ ip: IP, failures: 1, windowStartedAt: 0 });
    expect(isIpBlocked(second, 2 * MINUTE)).toBe(false);
    expect(third).toEqual({
      ip: IP,
      failures: 3,
      windowStartedAt: 0,
      blockedUntil: 12 * MINUTE,
    });
    expect(isIpBlocked(third, 12 * MINUTE - 1)).toBe(true);
    expect(isIpBlocked(third, 12 * MINUTE)).toBe(false);
  });

  it('Должен начинать подсчёт заново, когда окно закончилось', () => {
    const old = addIpFailure(addIpFailure(null, IP, 0, policy), IP, MINUTE, policy);

    expect(addIpFailure(old, IP, 10 * MINUTE, policy)).toEqual({
      ip: IP,
      failures: 1,
      windowStartedAt: 10 * MINUTE,
    });
  });

  it('Должен начинать подсчёт заново после окончания блокировки', () => {
    const blocked = { ip: IP, failures: 3, windowStartedAt: 0, blockedUntil: 10 * MINUTE };

    expect(addIpFailure(blocked, IP, 10 * MINUTE, policy)).toMatchObject({
      failures: 1,
      windowStartedAt: 10 * MINUTE,
    });
  });

  it('Должен считать запись устаревшей только без активной блокировки и после окна', () => {
    const counting = { ip: IP, failures: 1, windowStartedAt: 0 };
    const blocked = { ...counting, blockedUntil: 20 * MINUTE };

    expect(isIpFailuresStale(counting, 5 * MINUTE, policy)).toBe(false);
    expect(isIpFailuresStale(counting, 10 * MINUTE, policy)).toBe(true);
    expect(isIpFailuresStale(blocked, 15 * MINUTE, policy)).toBe(false);
    expect(isIpFailuresStale(blocked, 20 * MINUTE, policy)).toBe(true);
  });
});
