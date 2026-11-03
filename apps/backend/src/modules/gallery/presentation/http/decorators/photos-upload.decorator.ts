import {
  applyDecorators,
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  PHOTO_MAX_SIZE_BYTES,
  PHOTO_UPLOAD_BATCH_MAX_BYTES,
  PHOTO_UPLOAD_BATCH_MAX_FILES,
} from 'constants/gallery';
import type { Request } from 'express';
import { UploadSlot } from '~/core/rate-limit/presentation/http/decorators/upload-slot.decorator';
import { GALLERY_MESSAGES } from '~/modules/gallery/application/constants/gallery-messages';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

export const PHOTOS_FIELD = 'files';

// запас на заголовки частей multipart поверх самих файлов
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024;
const MAX_REQUEST_BYTES = PHOTO_UPLOAD_BATCH_MAX_BYTES + MULTIPART_OVERHEAD_BYTES;

const MulterInterceptor = FilesInterceptor(PHOTOS_FIELD, PHOTO_UPLOAD_BATCH_MAX_FILES, {
  limits: {
    fileSize: PHOTO_MAX_SIZE_BYTES,
    files: PHOTO_UPLOAD_BATCH_MAX_FILES,
    // кроме файлов в форме ничего нет
    fields: 0,
    parts: PHOTO_UPLOAD_BATCH_MAX_FILES,
  },
  // браузеры шлют имя файла в UTF-8, а busboy по умолчанию читает его как latin1 — кириллица сломалась бы
  defParamCharset: 'utf8',
});

/** Ошибки multer — по-русски и в едином формате. */
const toUploadError = (error: unknown): unknown => {
  if (error instanceof PayloadTooLargeException)
    return new ErrorWithDetails({
      status: HttpStatus.PAYLOAD_TOO_LARGE,
      message: GALLERY_MESSAGES.photoTooLarge,
      details: GALLERY_MESSAGES.photoTooLargeDetails,
    });

  if (error instanceof HttpException && error.getStatus() === HttpStatus.BAD_REQUEST)
    return new ErrorWithDetails({
      status: HttpStatus.BAD_REQUEST,
      message: GALLERY_MESSAGES.formFailed,
      details: error.message,
    });

  return error;
};

/**
 * Часть папки — multipart, поле files: до 20 файлов по 30 МБ, в памяти.
 * Размер запроса проверяется по Content-Length ещё до чтения тела, чтобы не держать в памяти лишнее.
 * Guards отрабатывают раньше interceptor'ов — без сессии и свободного слота загрузки файлы даже не читаются.
 */
@Injectable()
class PhotosUploadInterceptor implements NestInterceptor {
  private readonly multer = new MulterInterceptor();

  async intercept(context: ExecutionContext, next: CallHandler) {
    const length = Number(context.switchToHttp().getRequest<Request>().headers['content-length']);

    if (!Number.isFinite(length))
      throw new ErrorWithDetails({
        status: HttpStatus.LENGTH_REQUIRED,
        message: GALLERY_MESSAGES.lengthRequired,
        details: GALLERY_MESSAGES.lengthRequiredDetails,
      });
    if (length > MAX_REQUEST_BYTES)
      throw new ErrorWithDetails({
        status: HttpStatus.PAYLOAD_TOO_LARGE,
        message: GALLERY_MESSAGES.batchTooLarge,
        details: GALLERY_MESSAGES.batchTooLargeDetails,
      });

    try {
      return await this.multer.intercept(context, next);
    } catch (error) {
      throw toUploadError(error);
    }
  }
}

export const PhotosUpload = () =>
  applyDecorators(UploadSlot(), UseInterceptors(PhotosUploadInterceptor));
