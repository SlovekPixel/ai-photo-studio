export const COMFY_ERROR_CODES = [
  'api-key-missing',
  'api-key-invalid',
  'insufficient-credits',
  'subscription-inactive',
  'account-problem',
  'rate-limited',
  'cloud-unavailable',
  'request-failed',
  'workflow-rejected',
  'execution-failed',
  'timeout',
  'empty-result',
] as const;

export type ComfyErrorCodeType = (typeof COMFY_ERROR_CODES)[number];

/**
 * После этих ошибок остальные задачи упадут точно так же (нет ключа, кончились кредиты,
 * Cloud недоступен, шаблон не принят) — генерация останавливается сразу, а не перебирает все.
 */
const FATAL_CODES: ReadonlySet<ComfyErrorCodeType> = new Set([
  'api-key-missing',
  'api-key-invalid',
  'insufficient-credits',
  'subscription-inactive',
  'account-problem',
  'cloud-unavailable',
  'workflow-rejected',
]);

/** Ошибка ComfyUI с текстом для пользователя. По коду решается, продолжать ли остальные задачи. */
export class ComfyError extends Error {
  constructor(
    readonly code: ComfyErrorCodeType,
    message: string,
    readonly details?: string,
  ) {
    super(message);
    this.name = 'ComfyError';
  }

  get isFatal(): boolean {
    return FATAL_CODES.has(this.code);
  }
}
