import {
  DISK_UPLOAD_MAX_PICKED_FILES,
  DISK_UPLOAD_STATUSES,
  YANDEX_DISK_ROOT_FOLDER,
} from 'constants/yandex-disk';
import { z } from 'zod';

export const yandexDiskStatusSchema = z.object({
  configured: z.boolean().meta({
    title: 'Задан ли токен Яндекс Диска',
    description:
      'false — выгрузка на Яндекс Диск недоступна, пока администратор не сохранит токен в настройках',
  }),
});

/**
 * Что выгрузить: результаты генерации (setId и runId) — выбранные или, без fileIds, все;
 * или выбранные результаты разных генераций — только fileIds.
 */
export const startDiskUploadSchema = z
  .object({
    setId: z
      .uuid('Некорректный ID набора')
      .optional()
      .meta({ title: 'ID набора с результатами', description: 'Вместе с runId' }),
    runId: z
      .uuid('Некорректный ID генерации')
      .optional()
      .meta({ title: 'ID генерации', description: 'Нет — выгружаются fileIds из любых генераций' }),
    fileIds: z
      .array(z.uuid('Некорректный ID результата'))
      .min(1, 'Не выбрано ни одного результата')
      .max(
        DISK_UPLOAD_MAX_PICKED_FILES,
        `За одну выгрузку — не больше ${DISK_UPLOAD_MAX_PICKED_FILES} фото`,
      )
      .optional()
      .meta({ title: 'Только эти результаты', description: 'Без генерации — обязательно' }),
  })
  .refine(
    ({ setId, runId, fileIds }) =>
      setId && runId ? true : !setId && !runId && fileIds !== undefined,
    { message: 'Укажите генерацию (setId и runId) или выбранные результаты', path: ['fileIds'] },
  );

export const diskUploadPreviewSchema = z.object({
  folders: z.array(z.string()).meta({ title: 'Папки назначения от корня Диска' }),
  count: z.number().int().nonnegative().meta({ title: 'Число выбранных фото' }),
});

export const diskUploadStatusSchema = z.enum(DISK_UPLOAD_STATUSES).meta({
  title: 'Состояние выгрузки',
  description:
    'queued — ждёт очереди, running — выгружается, done — закончилась (часть фото могла не выгрузиться), ' +
    'failed — прервана ошибкой: нет токена, кончилось место, Диск недоступен, сервер перезапустили',
});

export const diskUploadFailureSchema = z.object({
  name: z.string().meta({ title: 'Путь фото в папке генерации', example: 'IMG_01_00001_.png' }),
  message: z.string().meta({ title: 'Почему не выгружено' }),
});

export const diskUploadErrorSchema = z.object({
  message: z
    .string()
    .meta({ title: 'Что случилось', example: 'На Яндекс Диске закончилось место' }),
  details: z.string().optional().meta({ title: 'Подробности и что делать' }),
});

export const diskUploadSchema = z.object({
  id: z.string().meta({ title: 'ID выгрузки' }),
  folder: z
    .string()
    .meta({ title: 'Общая папка результатов внутри ai_photo_studio', example: 'Обложки поло' }),
  path: z.string().meta({
    title: 'Путь на Диске',
    example: `${YANDEX_DISK_ROOT_FOLDER}/Обложки поло`,
  }),
  url: z.string().meta({ title: 'Папка в веб-интерфейсе Яндекс Диска' }),
  status: diskUploadStatusSchema,
  total: z.number().int().meta({ title: 'Сколько фото выгружается' }),
  uploaded: z.number().int().meta({ title: 'Сколько уже на Диске' }),
  failed: z.number().int().meta({ title: 'Сколько не выгрузилось' }),
  failures: z.array(diskUploadFailureSchema).meta({
    title: 'Что не выгрузилось и почему',
    description: 'Первые 20; всего — в failed',
  }),
  error: diskUploadErrorSchema.nullable().meta({ title: 'Почему выгрузка прервана' }),
  createdAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
});

export const diskUploadsListSchema = z.object({
  items: z.array(diskUploadSchema).meta({
    title: 'Выгрузки пользователя за сутки',
    description: 'Новые первыми: по ним сайт показывает ход выгрузок, начатых и в другой вкладке',
  }),
});
