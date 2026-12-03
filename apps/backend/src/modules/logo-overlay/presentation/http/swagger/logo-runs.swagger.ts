import { applyDecorators, HttpStatus } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
} from '@nestjs/swagger';
import {
  LOGO_PHOTO_MAX_SIZE_MB,
  LOGO_PHOTO_MIN_RESOLUTION,
  LOGO_RUN_MAX_PHOTOS,
} from 'constants/logo-overlay';
import { ZIP_MIME_TYPE } from '~/modules/gallery/application/constants/result-archive';
import {
  LOGO_PHOTOS_FIELD,
  SVG_RASTER_FIELD,
} from '~/modules/logo-overlay/presentation/http/decorators/logo-photos-upload.decorator';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

const AUTH = { [HttpStatus.UNAUTHORIZED]: 'Требуется авторизация' } as const;
const RUN = {
  ...AUTH,
  [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
  [HttpStatus.NOT_FOUND]: 'Запуска нет или он чужой',
} as const;

export const GetLogoRunsSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: '«Архивы» добавления логотипа',
      description: 'Пользователю — свои запуски, администратору — всех; новые первыми.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(AUTH),
  );

export const CreateLogoRunSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Новый запуск добавления логотипа',
      description:
        'Пустой «архив»; фото в него — частями через POST /api/logo-runs/{id}/photos. ' +
        'Название — <ник>_<дд.мм.гггг>_<время в секундах>.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH,
      [HttpStatus.CONFLICT]: 'У пользователя уже идёт добавление логотипа',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 не настроено',
    }),
  );

export const GetLogoRunSwagger = () =>
  applyDecorators(
    ApiOperation({ summary: 'Запуск с фото' }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(RUN),
  );

export const CreateSvgRunSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Новый запуск добавления SVG',
      description:
        'Принимает подготовленный в браузере PNG. Фото загружаются тем же способом, что для фирменного логотипа.',
    }),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: [SVG_RASTER_FIELD],
        properties: { [SVG_RASTER_FIELD]: { type: 'string', format: 'binary' } },
      },
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH,
      [HttpStatus.BAD_REQUEST]: 'Некорректное изображение или параметры положения',
      [HttpStatus.CONFLICT]: 'У пользователя уже идёт добавление логотипа или SVG',
      [HttpStatus.PAYLOAD_TOO_LARGE]: 'Изображение слишком большое',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 не настроено',
    }),
  );

export const AddLogoPhotosSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Часть фото — сразу под логотип',
      description:
        `До 20 файлов по ${LOGO_PHOTO_MAX_SIZE_MB} МБ и 64 МБ за запрос, в запуске — до ${LOGO_RUN_MAX_PHOTOS} фото. ` +
        `Минимальное разрешение фото — ${LOGO_PHOTO_MIN_RESOLUTION}. ` +
        'Каждое фото получает логотип и ложится в logo-overlays/<запуск>/ уже с ним; исходник не хранится ' +
        'нигде. Формат — как у исходника. Повтор имени — с номером: a_2.png.',
    }),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: [LOGO_PHOTOS_FIELD],
        properties: {
          [LOGO_PHOTOS_FIELD]: { type: 'array', items: { type: 'string', format: 'binary' } },
        },
      },
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...RUN,
      [HttpStatus.CONFLICT]:
        'В запуске больше 200 фото, не хватает места или у пользователя идёт другой запуск',
      [HttpStatus.PAYLOAD_TOO_LARGE]: 'Фото или часть слишком большие',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 не настроено',
    }),
  );

export const FinishLogoRunSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Запуск закончился или отменён',
      description:
        'У пользователя идёт один запуск за раз: после этого можно начать следующий. Фото остаются. ' +
        'Без вызова запуск освободится сам через 2 минуты без новых фото.',
    }),
    ApiNoContentResponse({ description: 'Запуск освобождён' }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(RUN),
  );

export const GetLogoFileSwagger = () =>
  applyDecorators(
    ApiOperation({ summary: 'Фото с логотипом' }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({ ...RUN, [HttpStatus.NOT_FOUND]: 'Запуска или фото нет' }),
  );

export const DeleteLogoFilesSwagger = () =>
  applyDecorators(
    ApiOperation({ summary: 'Удалить выбранные фото запуска', description: 'Запуск остаётся.' }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(RUN),
  );

export const DeleteLogoRunSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Удалить «архив» целиком',
      description: 'Фото запуска уходят из бакета и описи. Сам по времени архив не удаляется.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(RUN),
  );

export const CreateLogoArchiveTicketSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Пропуск на ZIP запуска',
      description:
        'Одноразовый, на минуту, для GET /api/logo-runs/{id}/archive?ticket=…: все фото или выбранные (fileIds).',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse(RUN),
  );

export const GetLogoArchiveSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'ZIP запуска',
      description:
        'Без access-токена: доступ по пропуску, он сгорает при первом скачивании. Архив назван по запуску.',
    }),
    ApiProduces(ZIP_MIME_TYPE),
    ApiOkResponse({ schema: { type: 'string', format: 'binary' } }),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID или нет пропуска',
      [HttpStatus.NOT_FOUND]: 'Пропуск недействителен, запуска нет или в нём нет фото',
    }),
  );
