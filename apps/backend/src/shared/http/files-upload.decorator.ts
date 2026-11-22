import {
  applyDecorators,
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
  type Type,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { UploadSlot } from '~/core/rate-limit/presentation/http/decorators/upload-slot.decorator';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

/** Тексты ошибок загрузки — у каждого раздела свои лимиты. */
export interface FilesUploadMessagesType {
  fileTooLarge: string;
  fileTooLargeDetails: string;
  batchTooLarge: string;
  batchTooLargeDetails: string;
  lengthRequired: string;
  lengthRequiredDetails: string;
  formFailed: string;
}

export interface FilesUploadOptionsType {
  field: string;
  maxFiles: number;
  maxFileBytes: number;
  /** Сколько весят все файлы части вместе. */
  maxBatchBytes: number;
  messages: FilesUploadMessagesType;
}

// запас на заголовки частей multipart поверх самих файлов
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;

/**
 * Часть файлов — multipart: не больше maxFiles файлов по maxFileBytes, в памяти. Размер запроса проверяется
 * по Content-Length ещё до чтения тела, чтобы не держать в памяти лишнее. Guards отрабатывают раньше
 * interceptor'ов — без сессии и свободного слота загрузки файлы даже не читаются.
 */
export const createFilesUpload = ({
  field,
  maxFiles,
  maxFileBytes,
  maxBatchBytes,
  messages,
}: FilesUploadOptionsType) => {
  const MulterInterceptor = FilesInterceptor(field, maxFiles, {
    limits: {
      fileSize: maxFileBytes,
      files: maxFiles,
      // кроме файлов в форме ничего нет
      fields: 0,
      parts: maxFiles,
    },
    // браузеры шлют имя файла в UTF-8, а busboy по умолчанию читает его как latin1 — кириллица сломалась бы
    defParamCharset: 'utf8',
  });
  const maxRequestBytes = maxBatchBytes + MULTIPART_OVERHEAD_BYTES;

  /** Ошибки multer — по-русски и в едином формате. */
  const toUploadError = (error: unknown): unknown => {
    if (error instanceof PayloadTooLargeException)
      return new ErrorWithDetails({
        status: HttpStatus.PAYLOAD_TOO_LARGE,
        message: messages.fileTooLarge,
        details: messages.fileTooLargeDetails,
      });

    if (error instanceof HttpException && error.getStatus() === HttpStatus.BAD_REQUEST)
      return new ErrorWithDetails({
        status: HttpStatus.BAD_REQUEST,
        message: messages.formFailed,
        details: error.message,
      });

    return error;
  };

  @Injectable()
  class FilesUploadInterceptor implements NestInterceptor {
    private readonly multer = new MulterInterceptor();

    async intercept(context: ExecutionContext, next: CallHandler) {
      const length = Number(context.switchToHttp().getRequest<Request>().headers['content-length']);

      if (!Number.isFinite(length))
        throw new ErrorWithDetails({
          status: HttpStatus.LENGTH_REQUIRED,
          message: messages.lengthRequired,
          details: messages.lengthRequiredDetails,
        });
      if (length > maxRequestBytes)
        throw new ErrorWithDetails({
          status: HttpStatus.PAYLOAD_TOO_LARGE,
          message: messages.batchTooLarge,
          details: messages.batchTooLargeDetails,
        });

      try {
        return await this.multer.intercept(context, next);
      } catch (error) {
        throw toUploadError(error);
      }
    }
  }

  const interceptor: Type<NestInterceptor> = FilesUploadInterceptor;

  return () => applyDecorators(UploadSlot(), UseInterceptors(interceptor));
};
