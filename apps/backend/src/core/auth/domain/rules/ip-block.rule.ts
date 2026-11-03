import type { IpBlockPolicyType, IpFailuresType } from '~/core/auth/domain/types/ip-failures.type';

export const isIpBlocked = (entry: IpFailuresType | null, now: number): boolean =>
  entry?.blockedUntil !== undefined && entry.blockedUntil > now;

/** Запись больше ни на что не влияет: блокировки нет, окно подсчёта закончилось. */
export const isIpFailuresStale = (
  entry: IpFailuresType,
  now: number,
  { failureWindowMs }: IpBlockPolicyType,
): boolean => !isIpBlocked(entry, now) && now - entry.windowStartedAt >= failureWindowMs;

/** Учитывает ещё одну ошибку. На maxFailures-й ошибке в окне IP блокируется. */
export const addIpFailure = (
  entry: IpFailuresType | null,
  ip: string,
  now: number,
  policy: IpBlockPolicyType,
): IpFailuresType => {
  // окно закончилось или закончилась блокировка — считаем заново
  const current =
    entry && !isIpFailuresStale(entry, now, policy) && entry.blockedUntil === undefined
      ? entry
      : { ip, failures: 0, windowStartedAt: now };

  const failures = current.failures + 1;

  return failures >= policy.maxFailures
    ? { ...current, failures, blockedUntil: now + policy.blockDurationMs }
    : { ...current, failures };
};
