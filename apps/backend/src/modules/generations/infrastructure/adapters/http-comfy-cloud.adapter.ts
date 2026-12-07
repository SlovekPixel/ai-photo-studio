import { Inject, Injectable } from '@nestjs/common';
import type { ComfyServiceStatusType } from 'types/generations';
import { z } from 'zod';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
import {
  type IIntegrationSecretsPort,
  INTEGRATION_SECRETS_PORT,
} from '~/core/secrets/application/ports/integration-secrets.port';
import { createComfyError } from '~/modules/generations/application/errors/generations-errors';
import type { IComfyCloudPort } from '~/modules/generations/application/ports/comfy-cloud.port';
import { ComfyError } from '~/modules/generations/domain/errors/comfy.error';
import {
  classifyComfyFailure,
  describeExecutionError,
  extractExecutionError,
  outputFileSchema,
} from '~/modules/generations/domain/rules/comfy-failure.rule';
import { buildInputImageName } from '~/modules/generations/domain/rules/image-file.rule';
import type {
  ComfyImageUploadType,
  ComfyOutputFileType,
  ComfyPromptResultType,
  ComfyPromptStateType,
  ComfyWorkflowType,
} from '~/modules/generations/domain/types/comfy.type';
import {
  type ComfyResponseType,
  describeWorkflowRejection,
  extractErrorText,
  REQUEST_TIMEOUT_MS,
  requestBuffer,
  requestJson,
  STATUS_CHECK_TIMEOUT_MS,
  TRANSFER_TIMEOUT_MS,
} from '~/modules/generations/infrastructure/adapters/comfy-http';
import { isRecord } from '~/shared/utils/is-record';

// Статусы /api/job/{id}/status: терминальные по docs.comfy.org, плюс прежние имена из Python-версии
const COMPLETED_STATUSES = new Set(['success', 'completed']);
const FAILED_STATUSES = new Set(['error', 'non_retryable_error', 'lost', 'cancelled', 'failed']);
const QUEUED_STATUSES = new Set(['submitted', 'queued_waiting', 'pending', 'queued']);

const uploadResponseSchema = z.object({ name: z.string().min(1) });
const submitResponseSchema = z.object({ prompt_id: z.string().min(1) });
const jobStatusSchema = z.object({ status: z.string(), error_message: z.string().nullish() });
const jobSchema = z.object({
  outputs: z.record(z.string(), z.record(z.string(), z.unknown())).nullish().catch(null),
  preview_output: outputFileSchema.nullish().catch(null),
});

/**
 * Comfy Cloud (docs.comfy.org/development/cloud/api-reference). Ключ — из «Настроек» (core/secrets),
 * читается на каждом запросе: заменённый администратором ключ действует сразу. Он идёт в X-API-Key,
 * для платных узлов ещё и в extra_data. 401 — ключ, 402 — кредиты, 429 — подписка.
 */
@Injectable()
export class HttpComfyCloudAdapter implements IComfyCloudPort {
  private readonly baseUrl: string;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
    @Inject(INTEGRATION_SECRETS_PORT)
    private readonly secrets: IIntegrationSecretsPort,
  ) {
    this.baseUrl = config.get('COMFYUI_CLOUD_BASE_URL').replace(/\/+$/, '');
  }

  async uploadImage(image: ComfyImageUploadType, signal?: AbortSignal): Promise<string> {
    const form = new FormData();
    // В разных артикулах бывают файлы с одинаковым именем. В Cloud имя должно быть уникальным.
    form.append(
      'image',
      new Blob([image.data], { type: image.mimeType }),
      buildInputImageName(image.mimeType),
    );
    form.append('type', 'input');
    form.append('overwrite', 'false');

    const response = await this.request(
      '/api/upload/image',
      { method: 'POST', body: form },
      TRANSFER_TIMEOUT_MS,
      signal,
    );
    if (!response.ok) throw this.toHttpError(response, 'загрузка изображения');

    const uploaded = uploadResponseSchema.safeParse(response.body);
    if (!uploaded.success)
      throw createComfyError(
        'request-failed',
        'Comfy Cloud: неожиданный ответ на загрузку изображения',
      );

    return uploaded.data.name;
  }

  async submit(workflow: ComfyWorkflowType, signal?: AbortSignal): Promise<string> {
    const apiKey = await this.requireApiKey();
    const response = await this.request(
      '/api/prompt',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: workflow, extra_data: { api_key_comfy_org: apiKey } }),
      },
      REQUEST_TIMEOUT_MS,
      signal,
      apiKey,
    );

    if (response.status === 400)
      throw createComfyError('workflow-rejected', describeWorkflowRejection(response.body));
    if (!response.ok) throw this.toHttpError(response, 'отправка workflow');
    if (isRecord(response.body) && response.body.error)
      throw createComfyError('workflow-rejected', describeWorkflowRejection(response.body));

    const submitted = submitResponseSchema.safeParse(response.body);
    if (!submitted.success)
      throw createComfyError('request-failed', 'Comfy Cloud: ответ без prompt_id');

    return submitted.data.prompt_id;
  }

  async getState(promptId: string, signal?: AbortSignal): Promise<ComfyPromptStateType> {
    const response = await this.request(
      `/api/job/${encodeURIComponent(promptId)}/status`,
      { method: 'GET' },
      REQUEST_TIMEOUT_MS,
      signal,
    );
    if (!response.ok) throw this.toHttpError(response, 'статус задачи');

    const parsed = jobStatusSchema.safeParse(response.body);
    if (!parsed.success)
      throw createComfyError('request-failed', 'Comfy Cloud: ответ без статуса задачи');

    const { status, error_message: errorMessage } = parsed.data;

    if (COMPLETED_STATUSES.has(status))
      return { phase: 'done', result: await this.fetchResult(promptId, signal) };
    if (FAILED_STATUSES.has(status))
      return {
        phase: 'failed',
        error: await this.describeFailure(promptId, status, errorMessage, signal),
      };

    return { phase: QUEUED_STATUSES.has(status) ? 'queued' : 'running' };
  }

  async download(file: ComfyOutputFileType, signal?: AbortSignal): Promise<Buffer> {
    const query = new URLSearchParams({
      filename: file.filename,
      subfolder: file.subfolder,
      type: file.type,
    });
    const viewUrl = `${this.baseUrl}/api/view?${query}`;
    const response = await requestBuffer(
      viewUrl,
      { method: 'GET', headers: { 'X-API-Key': await this.requireApiKey() }, redirect: 'manual' },
      this.options(TRANSFER_TIMEOUT_MS, signal),
    );

    if (response.status < 300 || response.status >= 400) {
      if (!response.ok) throw this.toHttpError(response, 'скачивание результата');

      return response.body;
    }

    const location = response.headers.get('location');
    if (!location)
      throw createComfyError('request-failed', 'Comfy Cloud: /api/view вернул редирект без адреса');

    // подписанная ссылка на хранилище: ключ туда не уходит
    const stored = await requestBuffer(
      new URL(location, viewUrl).toString(),
      { method: 'GET' },
      this.options(TRANSFER_TIMEOUT_MS, signal),
    );
    if (!stored.ok)
      throw createComfyError(
        'request-failed',
        `Comfy Cloud, скачивание результата: HTTP ${stored.status}`,
      );

    return stored.body;
  }

  async checkConnection(): Promise<ComfyServiceStatusType> {
    const apiKey = await this.secrets.get('comfyui');
    if (!apiKey) return { ok: false, message: 'Comfy Cloud: не задан ключ ComfyUI' };

    try {
      await this.verifyKey(apiKey);

      return { ok: true, message: 'Comfy Cloud доступен, ключ принят' };
    } catch (error) {
      if (!(error instanceof ComfyError)) throw error;

      return {
        ok: false,
        message: error.code === 'request-failed' ? 'Comfy Cloud ответил ошибкой' : error.message,
      };
    }
  }

  /** Ключ проверяется чтением очереди: это не тратит кредиты. */
  async verifyKey(apiKey: string): Promise<void> {
    const response = await this.request(
      '/api/queue',
      { method: 'GET' },
      STATUS_CHECK_TIMEOUT_MS,
      undefined,
      apiKey,
    );
    if (!response.ok) throw this.toHttpError(response, 'проверка ключа');
  }

  /** Ключ из «Настроек»; удалили — запросы к Cloud не идут, генерация останавливается с понятной причиной. */
  private async requireApiKey(): Promise<string> {
    const apiKey = await this.secrets.get('comfyui');
    if (!apiKey) throw createComfyError('api-key-missing');

    return apiKey;
  }

  private async fetchResult(
    promptId: string,
    signal?: AbortSignal,
  ): Promise<ComfyPromptResultType> {
    const response = await this.request(
      `/api/jobs/${encodeURIComponent(promptId)}`,
      { method: 'GET' },
      REQUEST_TIMEOUT_MS,
      signal,
    );
    if (!response.ok) throw this.toHttpError(response, 'результат задачи');

    const job = jobSchema.safeParse(response.body);

    return {
      outputs: (job.success && job.data.outputs) || {},
      preview: (job.success && job.data.preview_output) || null,
    };
  }

  /** Подробности сбоя — из карточки задачи, если она доступна; иначе — из статуса. */
  private async describeFailure(
    promptId: string,
    status: string,
    errorMessage: string | null | undefined,
    signal?: AbortSignal,
  ): Promise<ComfyError> {
    const job = await this.request(
      `/api/jobs/${encodeURIComponent(promptId)}`,
      { method: 'GET' },
      REQUEST_TIMEOUT_MS,
      signal,
    ).catch(() => null);
    const executionError = job?.ok && isRecord(job.body) ? extractExecutionError(job.body) : null;

    const reason = [executionError?.exception_type, executionError?.exception_message, errorMessage]
      .filter(Boolean)
      .join(' ');
    const details = executionError
      ? describeExecutionError(executionError)
      : errorMessage?.trim() || `Задача завершилась со статусом ${status}`;

    return createComfyError(classifyComfyFailure(reason), details);
  }

  /** Статус ответа Cloud → понятная причина. */
  private toHttpError(response: ComfyResponseType<unknown>, action: string): ComfyError {
    const text = extractErrorText(response.body);
    const technical = `Comfy Cloud, ${action}: HTTP ${response.status}${text ? ` — ${text}` : ''}`;

    if (response.status === 401 || response.status === 403)
      return createComfyError('api-key-invalid', technical);
    if (response.status === 402) return createComfyError('insufficient-credits', technical);
    if (response.status === 429) return createComfyError('subscription-inactive', technical);

    const code = text ? classifyComfyFailure(text) : 'execution-failed';

    return createComfyError(code === 'execution-failed' ? 'request-failed' : code, technical);
  }

  /** apiKey — проверяемый ключ; без него — ключ из «Настроек». */
  private async request(
    path: string,
    init: RequestInit,
    timeoutMs: number,
    signal?: AbortSignal,
    apiKey?: string,
  ) {
    const key = apiKey ?? (await this.requireApiKey());

    return requestJson(
      `${this.baseUrl}${path}`,
      { ...init, redirect: 'error', headers: { ...init.headers, 'X-API-Key': key } },
      this.options(timeoutMs, signal),
    );
  }

  private options(timeoutMs: number, signal?: AbortSignal) {
    return {
      target: 'Comfy Cloud',
      timeoutMs,
      signal,
      unavailableCode: 'cloud-unavailable' as const,
    };
  }
}
