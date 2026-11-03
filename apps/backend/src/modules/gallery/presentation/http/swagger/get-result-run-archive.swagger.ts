import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProduces } from '@nestjs/swagger';
import { ZIP_MIME_TYPE } from '~/modules/gallery/application/constants/result-archive';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const GetResultRunArchiveSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Архив результатов генерации (ZIP)',
      description:
        'Все результаты генерации с путями как в results/<папка генерации>/ набора, без сжатия — ' +
        'размер известен заранее (Content-Length). Без access-токена: доступ по пропуску из ' +
        'POST /api/photo-sets/{id}/runs/{runId}/archive-ticket, он сгорает при первом скачивании. ' +
        'Сбой хранилища посреди архива обрывает соединение — неполный архив не уйдёт за целый.',
    }),
    ApiProduces(ZIP_MIME_TYPE),
    ApiOkResponse({ schema: { type: 'string', format: 'binary' } }),
    ...ApiDefaultErrorsResponse({
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID или нет пропуска',
      [HttpStatus.NOT_FOUND]:
        'Пропуск недействителен (истёк, использован, выдан на другую генерацию), генерации нет или файл пропал из хранилища',
      [HttpStatus.SERVICE_UNAVAILABLE]: 'Хранилище S3 недоступно',
    }),
  );
