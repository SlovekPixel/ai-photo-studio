import { Inject, Injectable } from '@nestjs/common';
import { YANDEX_DISK_ROOT_FOLDER } from 'constants/yandex-disk';
import { z } from 'zod';
import {
  type IValidatedConfigPort,
  VALIDATED_CONFIG_PORT,
} from '~/core/config/application/ports/validated-config.port';
import {
  type IIntegrationSecretsPort,
  INTEGRATION_SECRETS_PORT,
} from '~/core/secrets/application/ports/integration-secrets.port';
import { createDiskError } from '~/modules/yandex-disk/application/errors/yandex-disk-errors';
import type {
  DiskUploadResultType,
  IYandexDiskPort,
} from '~/modules/yandex-disk/application/ports/yandex-disk.port';
import type { DiskErrorCodeType } from '~/modules/yandex-disk/domain/errors/disk.error';
import { DiskError } from '~/modules/yandex-disk/domain/errors/disk.error';
import { describeError, findConnectionErrorCode } from '~/shared/utils/network-error';

/** Обычный запрос к API Диска. */
const REQUEST_TIMEOUT_MS = 10_000;
/** Загрузка файла в несколько мегабайт. */
const TRANSFER_TIMEOUT_MS = 120_000;
/** Сколько имён папки просить за запрос. */
const LIST_PAGE_SIZE = 1000;

const errorBodySchema = z.object({
  error: z.string().optional(),
  message: z.string().optional(),
  description: z.string().optional(),
});
const uploadLinkSchema = z.object({ href: z.url(), method: z.string().optional() });
const folderPageSchema = z.object({
  _embedded: z.object({
    items: z.array(z.object({ name: z.string() })),
    total: z.number().int(),
  }),
});

interface DiskResponseType {
  status: number;
  ok: boolean;
  body: unknown;
}

/** Путь от корня Диска — так его ждёт API. */
const toApiPath = (path: string) => `disk:/${path}`;

const parseBody = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text.slice(0, 500);
  }
};

/** Имя ошибки Диска: DiskPathPointsToExistentDirectoryError и т. п. */
const errorNameOf = (body: unknown): string | undefined => {
  const parsed = errorBodySchema.safeParse(body);

  return parsed.success ? parsed.data.error : undefined;
};

const errorTextOf = (body: unknown): string | undefined => {
  if (typeof body === 'string') return body.trim() || undefined;

  const parsed = errorBodySchema.safeParse(body);

  return parsed.success ? (parsed.data.message ?? parsed.data.description) : undefined;
};

const codeOfStatus = (status: number): DiskErrorCodeType => {
  if (status === 401) return 'token-invalid';
  if (status === 403) return 'forbidden';
  if (status === 413) return 'file-too-large';
  if (status === 429) return 'rate-limited';
  if (status === 507) return 'storage-full';
  // 423 — Диск на техработах и только читает
  if (status === 423 || status >= 500) return 'unavailable';

  return 'request-failed';
};

/**
 * Яндекс Диск через REST API (yandex.ru/dev/disk-api). Токен — из «Настроек» (core/secrets), читается
 * на каждом запросе; он идёт в Authorization: OAuth. Файл кладётся в два шага: ссылка на загрузку,
 * затем PUT по ней (ссылке токен не нужен).
 */
@Injectable()
export class HttpYandexDiskAdapter implements IYandexDiskPort {
  private readonly baseUrl: string;

  constructor(
    @Inject(VALIDATED_CONFIG_PORT)
    config: IValidatedConfigPort,
    @Inject(INTEGRATION_SECRETS_PORT)
    private readonly secrets: IIntegrationSecretsPort,
  ) {
    this.baseUrl = `${config.get('YANDEX_DISK_BASE_URL').replace(/\/+$/, '')}/v1/disk`;
  }

  async isConfigured(): Promise<boolean> {
    return (await this.secrets.get('yandex-disk')) !== null;
  }

  /** Писать нужно в любое место Диска, а читать — содержимое папок: проверяются оба права. */
  async verifyToken(token: string): Promise<void> {
    await this.createFolderAs(token, YANDEX_DISK_ROOT_FOLDER);
    await this.listNamesAs(token, YANDEX_DISK_ROOT_FOLDER);
  }

  async createFolder(path: string, signal?: AbortSignal): Promise<void> {
    await this.createFolderAs(await this.requireToken(), path, signal);
  }

  async listNames(path: string, signal?: AbortSignal): Promise<string[] | null> {
    return this.listNamesAs(await this.requireToken(), path, signal);
  }

  private async createFolderAs(token: string, path: string, signal?: AbortSignal): Promise<void> {
    const response = await this.api(token, 'PUT', '/resources', { path: toApiPath(path) }, signal);
    if (response.ok) return;
    if (
      response.status === 409 &&
      errorNameOf(response.body) === 'DiskPathPointsToExistentDirectoryError'
    )
      return;

    throw this.toError(response, `папка «${path}»`);
  }

  private async listNamesAs(
    token: string,
    path: string,
    signal?: AbortSignal,
  ): Promise<string[] | null> {
    const names: string[] = [];

    // страница может быть меньше запрошенной — следующая начинается сразу за полученными
    for (let offset = 0; ; offset = names.length) {
      const response = await this.api(
        token,
        'GET',
        '/resources',
        {
          path: toApiPath(path),
          limit: String(LIST_PAGE_SIZE),
          offset: String(offset),
          fields: '_embedded.items.name,_embedded.total',
        },
        signal,
      );
      if (response.status === 404) return null;
      if (!response.ok) throw this.toError(response, `содержимое папки «${path}»`);

      const page = folderPageSchema.safeParse(response.body);
      if (!page.success)
        throw createDiskError(
          'request-failed',
          `Яндекс Диск: неожиданный ответ на содержимое «${path}»`,
        );

      const { items, total } = page.data._embedded;
      names.push(...items.map(({ name }) => name));
      if (items.length === 0 || names.length >= total) return names;
    }
  }

  async upload(path: string, content: Buffer, signal?: AbortSignal): Promise<DiskUploadResultType> {
    const link = await this.api(
      await this.requireToken(),
      'GET',
      '/resources/upload',
      { path: toApiPath(path), overwrite: 'false' },
      signal,
    );
    if (link.status === 409 && errorNameOf(link.body) === 'DiskResourceAlreadyExistsError')
      return 'exists';
    if (!link.ok) throw this.toError(link, `ссылка на загрузку «${path}»`);

    const target = uploadLinkSchema.safeParse(link.body);
    if (!target.success)
      throw createDiskError('request-failed', 'Яндекс Диск: ответ без ссылки на загрузку');

    const response = await this.send(
      target.data.href,
      { method: target.data.method ?? 'PUT', body: new Blob([content]) },
      TRANSFER_TIMEOUT_MS,
      signal,
    );
    if (response.ok) return 'uploaded';
    if (response.status === 409 && errorNameOf(response.body) === 'DiskResourceAlreadyExistsError')
      return 'exists';

    throw this.toError(response, `загрузка «${path}»`);
  }

  /** Токен из «Настроек»; удалили — запросы к Диску не идут, выгрузка прерывается с понятной причиной. */
  private async requireToken(): Promise<string> {
    const token = await this.secrets.get('yandex-disk');
    if (!token) throw createDiskError('token-missing');

    return token;
  }

  private api(
    token: string,
    method: 'GET' | 'PUT',
    route: string,
    query: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<DiskResponseType> {
    return this.send(
      `${this.baseUrl}${route}?${new URLSearchParams(query)}`,
      { method, headers: { Authorization: `OAuth ${token}`, Accept: 'application/json' } },
      REQUEST_TIMEOUT_MS,
      signal,
    );
  }

  /** fetch с таймаутом. Сбой соединения — DiskError; HTTP-статус разбирает вызывающий. */
  private async send(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<DiskResponseType> {
    const timeout = AbortSignal.timeout(timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });

      return { status: response.status, ok: response.ok, body: parseBody(await response.text()) };
    } catch (error) {
      // сервер останавливается — это не ошибка Диска
      if (signal?.aborted) throw error;
      if (timeout.aborted)
        throw createDiskError('request-failed', `Яндекс Диск: нет ответа за ${timeoutMs / 1000} с`);

      const code = findConnectionErrorCode(error);
      if (code) throw createDiskError('unavailable', `Яндекс Диск: ${code}`);

      throw createDiskError('request-failed', `Яндекс Диск: ${describeError(error)}`);
    }
  }

  private toError({ status, body }: DiskResponseType, action: string): DiskError {
    const text = errorTextOf(body);

    return createDiskError(
      codeOfStatus(status),
      `Яндекс Диск, ${action}: HTTP ${status}${text ? ` — ${text}` : ''}`,
    );
  }
}
