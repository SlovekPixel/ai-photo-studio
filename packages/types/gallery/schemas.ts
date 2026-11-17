import {
  PHOTO_COPY_BATCH_MAX_FILES,
  PHOTO_SET_NAME_MAX_LENGTH,
  PHOTO_SET_NAME_PATTERN,
  RESERVED_FILE_NAME_PATTERN,
} from 'constants/gallery';
import { GENERATION_WORKFLOWS } from 'constants/generations';
import { z } from 'zod';

export const photoSetNameSchema = z
  .string()
  .trim()
  // macOS отдаёт ё и й разложенными на букву и знак — одно и то же название пишется одинаково
  .normalize('NFC')
  .min(1, 'Введите название набора')
  .max(PHOTO_SET_NAME_MAX_LENGTH, `Название — не длиннее ${PHOTO_SET_NAME_MAX_LENGTH} символов`)
  .regex(
    PHOTO_SET_NAME_PATTERN,
    'Название — буквы, цифры, пробел, дефис и подчёркивание; в начале буква или цифра',
  )
  .refine((name) => !RESERVED_FILE_NAME_PATTERN.test(name), 'Это имя зарезервировано системой')
  .meta({
    title: 'Название набора',
    description:
      'При создании — оно же «папка» набора в бакете S3: upload/<название>/; переименование папку не меняет. ' +
      'Не повторяется без учёта регистра',
    example: 'Осень 2026',
  });

export const createPhotoSetSchema = z.object({ name: photoSetNameSchema });

/** Новое название набора: файлы остаются в прежней «папке» бакета. */
export const renamePhotoSetSchema = z.object({ name: photoSetNameSchema });

export const photoSetSchema = z.object({
  id: z.uuid().meta({ title: 'ID набора' }),
  name: z.string().meta({ title: 'Название набора', example: 'Осень 2026' }),
  ownerLogin: z.string().meta({ title: 'Кто создал', example: 'maria' }),
  canManage: z.boolean().meta({
    title: 'Может ли текущий пользователь догружать фото, переименовать и удалить набор',
    description: 'Автор набора и администратор',
  }),
  photosCount: z.number().int().meta({ title: 'Сколько фото' }),
  totalBytes: z.number().int().meta({ title: 'Объём фото, байт' }),
  runsCount: z.number().int().meta({ title: 'Сколько генераций сохранено в results/' }),
  createdAt: z.iso.datetime().meta({ title: 'Когда создан' }),
});

export const storageUsageSchema = z.object({
  usedBytes: z.number().int().meta({ title: 'Занято всеми наборами, байт' }),
  limitBytes: z.number().int().meta({ title: 'Доступно всего, байт' }),
});

export const photoSetsListSchema = z.object({
  items: z.array(photoSetSchema),
  usage: storageUsageSchema,
  storageConfigured: z.boolean().meta({
    title: 'Настроено ли хранилище S3',
    description: 'false — нет бакета или ключей: наборы видны, но фото не загрузить и не открыть',
  }),
});

export const photoSchema = z.object({
  id: z.uuid().meta({ title: 'ID фото' }),
  name: z.string().meta({ title: 'Имя файла', example: 'IMG_0001.jpg' }),
  size: z.number().int().meta({ title: 'Размер, байт' }),
});

/** Генерация, результаты которой лежат в results/<folder>/ набора. */
export const resultRunSchema = z.object({
  id: z.uuid().meta({ title: 'ID генерации' }),
  folder: z.string().meta({
    title: 'Папка генерации в results/ набора',
    example: 'gpt-covers_2026-11-01_14-05-07',
  }),
  workflow: z.enum(GENERATION_WORKFLOWS).meta({ title: 'Сценарий' }),
  ownerLogin: z.string().meta({ title: 'Кто запустил', example: 'maria' }),
  canDelete: z.boolean().meta({
    title: 'Может ли тот, кто спрашивает, удалить генерацию или её результаты',
    description:
      'Автор генерации и администратор. Целиком она удаляется, как из истории: DELETE /api/generations/jobs/{id}; ' +
      'один результат — DELETE /api/generations/jobs/{runId}/results/{fileId}',
  }),
  filesCount: z.number().int().meta({ title: 'Сколько результатов' }),
  totalBytes: z.number().int().meta({ title: 'Объём результатов, байт' }),
  createdAt: z.iso.datetime().meta({ title: 'Когда генерация начала выполняться' }),
});

export const photoSetDetailsSchema = photoSetSchema.extend({
  photos: z.array(photoSchema).meta({ title: 'Фото по имени файла' }),
  runs: z.array(resultRunSchema).meta({ title: 'Генерации с результатами, новые первыми' }),
});

export const resultRunDetailsSchema = resultRunSchema.extend({
  files: z.array(photoSchema).meta({
    title: 'Результаты по пути внутри папки генерации',
    description: 'name — путь от папки генерации: «IMG_01.jpg» или «IMG_01/IMG_02_00001_.png»',
  }),
});

export const resultRunArchiveTicketSchema = z.object({
  ticket: z.string().meta({
    title: 'Пропуск на скачивание',
    description:
      'Для GET /api/photo-sets/{id}/runs/{runId}/archive?ticket=…: одноразовый, живёт минуту. ' +
      'Браузер качает архив по обычной ссылке, а к ней не приложить заголовок с access-токеном',
  }),
  expiresAt: z.iso.datetime().meta({ title: 'До какого момента действует пропуск' }),
});

export const copyPhotosSchema = z.object({
  sourceSetId: z.uuid('Некорректный ID набора').meta({ title: 'Из какого набора' }),
  photoIds: z
    .array(z.uuid('Некорректный ID фото'))
    .min(1, 'Не выбрано ни одного фото')
    .max(
      PHOTO_COPY_BATCH_MAX_FILES,
      `За один запрос — не больше ${PHOTO_COPY_BATCH_MAX_FILES} фото`,
    )
    .meta({ title: 'Какие фото копировать' }),
});

export const rejectedPhotoSchema = z.object({
  name: z.string().meta({ title: 'Имя файла', example: 'notes.jpg' }),
  reason: z.string().meta({
    title: 'Почему не принят',
    example: 'Файл не похож на изображение PNG, JPEG или WebP',
  }),
});

/** После удаления фото: набор с новыми числом фото и объёмом и освободившееся место. */
export const photoDeletionResultSchema = z.object({
  set: photoSetSchema,
  usage: storageUsageSchema,
});

/**
 * После удаления результата: генерация и набор с новыми числами и освободившееся место.
 * У генерации не осталось результатов (filesCount = 0) — в галерее её больше нет, в истории она остаётся.
 */
export const resultFileDeletionResultSchema = z.object({
  run: resultRunSchema,
  set: photoSetSchema,
  usage: storageUsageSchema,
});

export const photosUploadResultSchema = z.object({
  set: photoSetSchema,
  uploaded: z.array(photoSchema).meta({ title: 'Принятые фото' }),
  rejected: z.array(rejectedPhotoSchema).meta({ title: 'Непринятые файлы' }),
  usage: storageUsageSchema,
});
