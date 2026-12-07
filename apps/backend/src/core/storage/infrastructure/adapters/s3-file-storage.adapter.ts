import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { ConflictException, HttpStatus, type OnModuleDestroy } from '@nestjs/common';
import type { SaveS3SettingsType } from 'types/settings';
import { STORAGE_MESSAGES } from '~/core/storage/application/constants/storage-messages';
import { createStorageNotConfiguredError } from '~/core/storage/application/errors/storage-errors';
import type { IFileStoragePort } from '~/core/storage/application/ports/file-storage.port';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

const CONNECTION_TIMEOUT_MS = 5_000;
// фото до 30 МБ туда и обратно
const REQUEST_TIMEOUT_MS = 60_000;
// столько объектов удаляется одновременно (почему не DeleteObjects — см. deleteMany)
const DELETE_CONCURRENCY = 16;

const ACCESS_ERROR_NAMES: ReadonlySet<string> = new Set([
  'AccessDenied',
  'InvalidAccessKeyId',
  'SignatureDoesNotMatch',
]);

const describeError = (error: unknown): string =>
  (error as NodeJS.ErrnoException | undefined)?.code ??
  (error as Error | undefined)?.name ??
  String(error);

/** Ошибка SDK → понятный текст: ключи, бакет, недоступность или сбой конкретной операции. */
const toStorageError = (
  error: unknown,
  failedMessage: string,
  subject: string,
): ErrorWithDetails => {
  // до S3 не достучались: сеть, DNS, таймаут
  if (!(error instanceof S3ServiceException))
    return new ErrorWithDetails({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: STORAGE_MESSAGES.unavailable,
      details: `${subject}: ${describeError(error)}`,
    });

  const status = error.$metadata.httpStatusCode ?? 0;

  if (ACCESS_ERROR_NAMES.has(error.name) || status === HttpStatus.FORBIDDEN)
    return new ErrorWithDetails({
      status: HttpStatus.BAD_GATEWAY,
      message: STORAGE_MESSAGES.accessDenied,
      details: `${error.name}. ${STORAGE_MESSAGES.accessDeniedDetails}`,
    });
  if (error.name === 'NoSuchBucket')
    return new ErrorWithDetails({
      status: HttpStatus.BAD_GATEWAY,
      message: STORAGE_MESSAGES.bucketNotFound,
      details: STORAGE_MESSAGES.bucketNotFoundDetails,
    });
  if (status >= HttpStatus.INTERNAL_SERVER_ERROR)
    return new ErrorWithDetails({
      status: HttpStatus.SERVICE_UNAVAILABLE,
      message: STORAGE_MESSAGES.unavailable,
      details: `${subject}: ${error.name} (${status})`,
    });

  return new ErrorWithDetails({
    status: HttpStatus.BAD_GATEWAY,
    message: failedMessage,
    details: `${subject}: ${error.name}`,
  });
};

/**
 * Клиент одного S3-совместимого бакета. Использует path-style URL.
 */
export class S3FileStorageAdapter implements IFileStoragePort, OnModuleDestroy {
  private readonly bucket: string;
  private readonly client: S3Client | null;

  constructor({ endpoint, region, bucket, accessKeyId, secretAccessKey }: SaveS3SettingsType) {
    this.bucket = bucket;
    this.client =
      this.bucket && accessKeyId && secretAccessKey
        ? new S3Client({
            endpoint,
            region,
            credentials: { accessKeyId, secretAccessKey },
            forcePathStyle: true,
            // SDK с версии 3.729 сам добавляет CRC32 к каждому запросу и ждёт его в ответах.
            // Не всякое S3-совместимое хранилище это понимает — суммы только там, где их требует S3
            requestChecksumCalculation: 'WHEN_REQUIRED',
            responseChecksumValidation: 'WHEN_REQUIRED',
            requestHandler: {
              connectionTimeout: CONNECTION_TIMEOUT_MS,
              requestTimeout: REQUEST_TIMEOUT_MS,
            },
          })
        : null;
  }

  async isConfigured(): Promise<boolean> {
    return this.client !== null;
  }

  async put(
    key: string,
    data: Buffer,
    contentType: string,
    abortSignal?: AbortSignal,
  ): Promise<void> {
    const objectKey = this.checkKey(key);

    await this.call(
      (client) =>
        client.send(
          new PutObjectCommand({
            Bucket: this.bucket,
            Key: objectKey,
            Body: data,
            ContentType: contentType,
            ContentLength: data.length,
          }),
          { abortSignal },
        ),
      STORAGE_MESSAGES.writeFailed,
      key,
    );
  }

  async read(key: string, abortSignal?: AbortSignal): Promise<Readable | null> {
    const client = this.requireClient();
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: this.checkKey(key) });
    let body: unknown;

    try {
      ({ Body: body } = await client.send(command, { abortSignal }));
    } catch (error) {
      if (error instanceof S3ServiceException && error.name === 'NoSuchKey') return null;

      throw toStorageError(error, STORAGE_MESSAGES.readFailed, key);
    }

    // в Node тело ответа — поток прямо из сокета: файл не читается в память целиком
    if (body instanceof Readable) return body;

    throw new ErrorWithDetails({
      message: STORAGE_MESSAGES.readFailed,
      details: `${key}: тело ответа S3 — не поток`,
    });
  }

  async copy(sourceKey: string, targetKey: string): Promise<void> {
    const source = this.checkKey(sourceKey);
    const target = this.checkKey(targetKey);

    await this.call(
      (client) =>
        client.send(
          new CopyObjectCommand({
            Bucket: this.bucket,
            Key: target,
            // источник SDK шлёт заголовком как есть — кириллицу и пробелы кодируем сами, по частям пути
            CopySource: `${this.bucket}/${source.split('/').map(encodeURIComponent).join('/')}`,
          }),
        ),
      STORAGE_MESSAGES.copyFailed,
      `${sourceKey} → ${targetKey}`,
    );
  }

  async delete(keys: string[]): Promise<void> {
    await this.deleteMany(keys.map((key) => this.checkKey(key)));
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    // со слэшем: удаление «upload/Осень» не заденет «upload/Осень 2026»
    const folder = `${this.checkKey(prefix)}/`;
    const keys: string[] = [];
    let continuationToken: string | undefined;

    // Сначала весь список, потом удаление: удаление между страницами может сдвинуть следующую
    do {
      const page = await this.call(
        (client) =>
          client.send(
            new ListObjectsV2Command({
              Bucket: this.bucket,
              Prefix: folder,
              ContinuationToken: continuationToken,
            }),
          ),
        STORAGE_MESSAGES.deleteFailed,
        prefix,
      );

      for (const { Key } of page.Contents ?? []) if (Key) keys.push(Key);
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);

    await this.deleteMany(keys);
  }

  /** Проверяет доступ и ищет в новом бакете все объекты из описи приложения. */
  async verify(expected: Map<string, number>): Promise<void> {
    const signal = AbortSignal.timeout(40_000);
    let continuationToken: string | undefined;
    do {
      const page = await this.call(
        (client) =>
          client.send(
            new ListObjectsV2Command({
              Bucket: this.bucket,
              ContinuationToken: continuationToken,
              MaxKeys: expected.size ? 1000 : 1,
            }),
            { abortSignal: signal },
          ),
        STORAGE_MESSAGES.readFailed,
        this.bucket,
      );
      for (const { Key, Size } of page.Contents ?? [])
        if (Key && expected.get(Key) === Size) expected.delete(Key);
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (expected.size > 0 && continuationToken);

    if (expected.size > 0)
      throw new ConflictException(
        `В новом бакете отсутствуют файлы или не совпадают их размеры. Проверьте перенос объектов: ${expected.size}`,
      );

    const key = `.ai-photo-studio/check/${randomUUID()}`;
    const content = Buffer.from('ai-photo-studio');
    const cleanup = () =>
      this.call(
        (client) =>
          client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }), {
            abortSignal: AbortSignal.timeout(5_000),
          }),
        STORAGE_MESSAGES.deleteFailed,
        key,
      );
    try {
      await this.put(key, content, 'application/octet-stream', signal);
      const stored = await this.read(key, signal);
      if (!stored || !(await buffer(stored)).equals(content))
        throw new ErrorWithDetails({ message: 'Не удалось прочитать проверочный объект из S3' });
    } catch (error) {
      await cleanup().catch(() => undefined);
      throw error;
    }
    await cleanup();
  }

  onModuleDestroy(): void {
    this.client?.destroy();
  }

  /**
   * Поштучно и параллельно, а не DeleteObjects: для него S3 требует контрольную сумму,
   * и SDK шлёт CRC32 вместо прежнего MD5 — поддержка этого у S3-совместимых хранилищ не гарантирована.
   */
  private async deleteMany(keys: string[]): Promise<void> {
    const queue = [...keys];
    const worker = async () => {
      for (let key = queue.shift(); key !== undefined; key = queue.shift()) {
        const objectKey = key;

        await this.call(
          (client) => client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: objectKey })),
          STORAGE_MESSAGES.deleteFailed,
          objectKey,
        );
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(DELETE_CONCURRENCY, queue.length) }, () => worker()),
    );
  }

  private async call<T>(
    action: (client: S3Client) => Promise<T>,
    failedMessage: string,
    subject: string,
  ): Promise<T> {
    const client = this.requireClient();

    try {
      return await action(client);
    } catch (error) {
      throw toStorageError(error, failedMessage, subject);
    }
  }

  private requireClient(): S3Client {
    if (!this.client) throw createStorageNotConfiguredError();

    return this.client;
  }

  /** Пустые части и «..» в ключе — ошибка вызывающего кода; пустой префикс стёр бы весь бакет. */
  private checkKey(key: string): string {
    if (key.split('/').some((segment) => segment === '' || segment === '.' || segment === '..'))
      throw new ErrorWithDetails({ message: STORAGE_MESSAGES.invalidKey, details: key });

    return key;
  }
}
