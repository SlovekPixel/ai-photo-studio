import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiProduces } from '@nestjs/swagger';
import { ZIP_MIME_TYPE } from '~/modules/gallery/application/constants/result-archive';
import { AUTH_ERRORS } from '~/modules/gallery/presentation/http/swagger/gallery-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const CreateResultsArchiveTicketSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Пропуск на архив выбранных результатов разных генераций',
      description:
        'Одноразовый пропуск на минуту для GET /api/results/archive?ticket=…. Результаты — из одной ' +
        'генерации или из разных (лента последних генераций). Скачать может любой вошедший.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID или ничего не выбрано',
      [HttpStatus.NOT_FOUND]: 'Выбранного результата уже нет',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 не настроено',
    }),
  );

export const GetResultsArchiveSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Архив выбранных результатов (ZIP)',
      description:
        'Из одной генерации — как её архив: пути как в папке генерации, имя — по её названию. ' +
        'Из нескольких — у каждой генерации своя папка по названию, архив — «Результаты генераций.zip». ' +
        'Без access-токена: доступ по пропуску из POST /api/results/archive-ticket, он сгорает при первом скачивании.',
    }),
    ApiProduces(ZIP_MIME_TYPE),
    ApiOkResponse({ schema: { type: 'string', format: 'binary' } }),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.BAD_REQUEST]: 'Нет пропуска',
      [HttpStatus.NOT_FOUND]:
        'Пропуск недействителен (истёк, использован), выбранных результатов уже нет или файл пропал из хранилища',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 недоступно',
    }),
  );
