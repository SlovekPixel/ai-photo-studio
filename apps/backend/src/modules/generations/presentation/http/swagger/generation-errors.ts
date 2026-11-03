import { HttpStatus } from '@nestjs/common';
import { IMAGE_MAX_SIZE_MB } from 'constants/generations';

export const AUTH_ERRORS = {
  [HttpStatus.UNAUTHORIZED]: 'Требуется авторизация',
} as const;

export const JOB_ERRORS = {
  ...AUTH_ERRORS,
  [HttpStatus.BAD_REQUEST]: 'Некорректный ID',
  [HttpStatus.NOT_FOUND]: 'Генерации нет',
} as const;

export const MANAGE_JOB_ERRORS = {
  ...JOB_ERRORS,
  [HttpStatus.FORBIDDEN]: 'Генерация чужая: остановить и удалить её могут автор и администратор',
} as const;

export const START_ERRORS = {
  ...AUTH_ERRORS,
  [HttpStatus.BAD_REQUEST]:
    'Ошибка в полях формы, набора нет или в нём нет фото, файл — не изображение',
  [HttpStatus.CONFLICT]: 'У пользователя уже есть генерация в очереди или в работе',
  [HttpStatus.PAYLOAD_TOO_LARGE]: `Изображение больше ${IMAGE_MAX_SIZE_MB} МБ`,
  [HttpStatus.SERVICE_UNAVAILABLE]:
    'Не задан COMFYUI_API_KEY, недоступна очередь (Redis) или хранилище S3',
} as const;
