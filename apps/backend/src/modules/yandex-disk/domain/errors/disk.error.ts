export const DISK_ERROR_CODES = [
  'token-missing',
  'token-invalid',
  'forbidden',
  'storage-full',
  'file-too-large',
  'rate-limited',
  'unavailable',
  'request-failed',
] as const;

export type DiskErrorCodeType = (typeof DISK_ERROR_CODES)[number];

/** После этих ошибок упадут и остальные фото (нет токена, нет права, кончилось место) — выгрузка прерывается. */
const FATAL_CODES: ReadonlySet<DiskErrorCodeType> = new Set([
  'token-missing',
  'token-invalid',
  'forbidden',
  'storage-full',
  'unavailable',
]);

/** Сбои, которые проходят сами: повтор через несколько секунд обычно удаётся. */
const RETRYABLE_CODES: ReadonlySet<DiskErrorCodeType> = new Set([
  'rate-limited',
  'unavailable',
  'request-failed',
]);

/** Ошибка Яндекс Диска с текстом для пользователя. По коду решается, повторять ли и продолжать ли остальные фото. */
export class DiskError extends Error {
  constructor(
    readonly code: DiskErrorCodeType,
    message: string,
    readonly details?: string,
  ) {
    super(message);
    this.name = 'DiskError';
  }

  get isFatal(): boolean {
    return FATAL_CODES.has(this.code);
  }

  get isRetryable(): boolean {
    return RETRYABLE_CODES.has(this.code);
  }
}
