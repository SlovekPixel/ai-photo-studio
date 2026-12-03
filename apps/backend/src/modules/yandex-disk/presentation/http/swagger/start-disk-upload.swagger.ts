import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { YANDEX_DISK_ROOT_FOLDER } from 'constants/yandex-disk';
import { AUTH_ERRORS } from '~/modules/yandex-disk/presentation/http/swagger/yandex-disk-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

export const StartDiskUploadSwagger = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Выгрузить результаты генерации на Яндекс Диск',
      description:
        `Результаты генерации (setId и runId) — выбранные (fileIds) или, без них, все — или выбранные ` +
        `результаты разных генераций (только fileIds) — в ${YANDEX_DISK_ROOT_FOLDER}/<исходная папка> на Диске компании. ` +
        'Корень проверяется сразу, вложенные папки создаются при выгрузке. Фото уходят в фоне — ход в GET /api/yandex-disk/uploads. ' +
        'У адаптива используется путь первого набора. Для локальных файлов — папка инструмента и запуска. Занятое имя получает номер «a (1).png». ' +
        'Может любой вошедший — по одной выгрузке за раз; на весь сайт идёт одна, остальные ждут очереди.',
    }),
    ApiBearerAuth(),
    ...ApiDefaultErrorsResponse({
      ...AUTH_ERRORS,
      [HttpStatus.BAD_REQUEST]: 'Некорректный ID или список результатов',
      [HttpStatus.NOT_FOUND]:
        'Набора или генерации в нём нет, у генерации нет результатов или выбранного результата в ней нет',
      [HttpStatus.CONFLICT]: 'У пользователя уже есть выгрузка в очереди или в работе',
      [HttpStatus.BAD_GATEWAY]: 'Яндекс Диск ответил ошибкой',
      [HttpStatus.SERVICE_UNAVAILABLE]:
        'Не задан токен Яндекс Диска, Диск не принял его или недоступен; хранилище S3 не настроено',
      [HttpStatus.INSUFFICIENT_STORAGE]: 'На Яндекс Диске закончилось место',
    }),
  );
