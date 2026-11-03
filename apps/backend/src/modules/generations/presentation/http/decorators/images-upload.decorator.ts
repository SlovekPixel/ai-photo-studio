import {
  applyDecorators,
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  mixin,
  type NestInterceptor,
  PayloadTooLargeException,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { IMAGE_MAX_SIZE_BYTES, IMAGE_MAX_SIZE_MB } from 'constants/generations';
import { UploadSlot } from '~/core/rate-limit/presentation/http/decorators/upload-slot.decorator';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

const UPLOAD_LIMITS = {
  fileSize: IMAGE_MAX_SIZE_BYTES,
  files: 2,
  fields: 10,
  parts: 12,
  // промпты до 20 000 символов, кириллица в UTF-8 — по 2 байта
  fieldSize: 64 * 1024,
};

/** Ошибки multer — по-русски и в едином формате. */
const toUploadError = (error: unknown): unknown => {
  if (error instanceof PayloadTooLargeException)
    return new ErrorWithDetails({
      status: HttpStatus.PAYLOAD_TOO_LARGE,
      message: 'Изображение слишком большое',
      details: `Не больше ${IMAGE_MAX_SIZE_MB} МБ`,
    });

  if (error instanceof HttpException && error.getStatus() === HttpStatus.BAD_REQUEST)
    return new ErrorWithDetails({
      status: HttpStatus.BAD_REQUEST,
      message: 'Не удалось принять форму с файлами',
      details: error.message,
    });

  return error;
};

/**
 * multipart-форма с изображениями: по одному файлу на поле, в памяти, до 20 МБ.
 * Guards отрабатывают раньше interceptor'ов — без сессии и свободного слота загрузки файл даже не читается.
 */
export const ImagesUpload = (...fieldNames: string[]) => {
  const MulterInterceptor = FileFieldsInterceptor(
    fieldNames.map((name) => ({ name, maxCount: 1 })),
    {
      limits: UPLOAD_LIMITS,
      // браузеры шлют имя файла в UTF-8, а busboy по умолчанию читает его как latin1 —
      // кириллица в имени, которое потом видно в истории, сломалась бы
      defParamCharset: 'utf8',
    },
  );

  @Injectable()
  class ImagesUploadInterceptor implements NestInterceptor {
    private readonly multer = new MulterInterceptor();

    async intercept(context: ExecutionContext, next: CallHandler) {
      try {
        return await this.multer.intercept(context, next);
      } catch (error) {
        throw toUploadError(error);
      }
    }
  }

  return applyDecorators(UploadSlot(), UseInterceptors(mixin(ImagesUploadInterceptor)));
};
