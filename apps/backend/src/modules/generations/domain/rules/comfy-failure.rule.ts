import { z } from 'zod';
import type { ComfyErrorCodeType } from '~/modules/generations/domain/errors/comfy.error';
import type {
  ComfyExecutionErrorType,
  ComfyOutputFileType,
  ComfyPromptResultType,
} from '~/modules/generations/domain/types/comfy.type';
import { isRecord } from '~/shared/utils/is-record';

/**
 * Тексты, по которым видно причину сбоя внутри workflow.
 * API-узлы comfy.org (Gemini, GPT) пишут «Unauthorized: Please login first…», «Payment Required: Please add credits…».
 * Cloud: `exception_type` — InsufficientFundsError, InactiveSubscriptionError.
 */
const FAILURE_PATTERNS: [RegExp, ComfyErrorCodeType][] = [
  [
    /InsufficientFunds|Payment Required|add credits|insufficient (credits|funds|balance)/i,
    'insufficient-credits',
  ],
  [/InactiveSubscription|subscription (is )?(inactive|expired)/i, 'subscription-inactive'],
  [
    /Unauthorized|login first|invalid api[ _-]?key|api[ _-]?key is (invalid|missing)/i,
    'api-key-invalid',
  ],
  [/problem with your account/i, 'account-problem'],
  [/Rate Limit Exceeded/i, 'rate-limited'],
];

/** Причина сбоя по тексту ошибки ComfyUI; всё нераспознанное — ошибка самого workflow. */
export const classifyComfyFailure = (text: string): ComfyErrorCodeType =>
  FAILURE_PATTERNS.find(([pattern]) => pattern.test(text))?.[1] ?? 'execution-failed';

const executionErrorSchema = z.object({
  node_id: z.union([z.string(), z.number()]).transform(String).optional(),
  node_type: z.string().optional(),
  exception_type: z.string().optional(),
  exception_message: z.string().optional(),
});

/** `execution_error` из истории: отдельным полем или среди `status.messages` — как в Python-версии. */
export const extractExecutionError = (
  job: Record<string, unknown>,
): ComfyExecutionErrorType | null => {
  const direct = executionErrorSchema.safeParse(job.execution_error);
  if (direct.success) return direct.data;

  for (const status of [job.status, job.execution_status]) {
    const messages = isRecord(status) && Array.isArray(status.messages) ? status.messages : [];

    for (const message of messages) {
      if (!Array.isArray(message) || message[0] !== 'execution_error') continue;

      const parsed = executionErrorSchema.safeParse(message[1]);
      if (parsed.success) return parsed.data;
    }
  }

  return null;
};

/** Подробности сбоя для пользователя: узел и исключение. Трейсбек в интерфейс не идёт. */
export const describeExecutionError = (error: ComfyExecutionErrorType): string =>
  [
    error.node_id || error.node_type
      ? `Узел ${[error.node_id, error.node_type && `(${error.node_type})`].filter(Boolean).join(' ')}`
      : null,
    [error.exception_type, error.exception_message?.trim()].filter(Boolean).join(': ') || null,
  ]
    .filter(Boolean)
    .join('\n');

/** Ключи выходов узла, где ComfyUI отдаёт файлы. */
const OUTPUT_MEDIA_KEYS = ['images', 'video', 'audio', 'a_images', 'b_images'] as const;

export const outputFileSchema = z.object({
  filename: z.string().min(1),
  subfolder: z.string().default(''),
  type: z.string().default('output'),
});

/** Первый файл узла сохранения, иначе превью задачи — как extract_primary_output_file в Python-версии. */
export const extractPrimaryOutputFile = (
  result: ComfyPromptResultType,
  saveNodeId: string,
): ComfyOutputFileType | null => {
  const nodeOutputs = result.outputs[saveNodeId] ?? {};

  for (const key of OUTPUT_MEDIA_KEYS) {
    const files = nodeOutputs[key];
    if (!Array.isArray(files)) continue;

    const file = outputFileSchema.safeParse(files[0]);
    if (file.success) return file.data;
  }

  return result.preview;
};
