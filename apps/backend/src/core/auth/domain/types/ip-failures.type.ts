/** Неудачные попытки авторизации с одного IP. */
export interface IpFailuresType {
  ip: string;
  /** Ошибок в текущем окне */
  failures: number;
  /** epoch ms начала окна подсчёта */
  windowStartedAt: number;
  /** epoch ms, до которого IP заблокирован */
  blockedUntil?: number;
}

export interface IpBlockPolicyType {
  /** Столько ошибок за окно — и IP блокируется */
  maxFailures: number;
  failureWindowMs: number;
  blockDurationMs: number;
}

/** Откуда пришёл запрос — то, что use-case знает о клиенте, не зная про HTTP. */
export interface ClientInfoType {
  ip: string;
}
