import {
  GALLERY_SECTIONS,
  PHOTO_DELETE_BATCH_MAX_FILES,
  PHOTO_SET_NAME_MAX_LENGTH,
  PHOTO_SET_NAME_PATTERN,
  RESERVED_FILE_NAME_PATTERN,
  RESULT_ARCHIVE_MAX_PICKED_FILES,
  WB_FOLDERS,
} from 'constants/gallery';
import { GENERATION_WORKFLOWS } from 'constants/generations';
import { z } from 'zod';

/** Название папки галереи — набора или подкатегории: оно же папка в бакете. */
const folderNameSchema = (requiredMessage: string) =>
  z
    .string()
    .trim()
    // macOS отдаёт ё и й разложенными на букву и знак — одно и то же название пишется одинаково
    .normalize('NFC')
    .min(1, requiredMessage)
    .max(PHOTO_SET_NAME_MAX_LENGTH, `Название — не длиннее ${PHOTO_SET_NAME_MAX_LENGTH} символов`)
    .regex(
      PHOTO_SET_NAME_PATTERN,
      'Название — буквы, цифры, пробел, дефис и подчёркивание; в начале буква или цифра',
    )
    .refine((name) => !RESERVED_FILE_NAME_PATTERN.test(name), 'Это имя зарезервировано системой');

export const photoSetNameSchema = folderNameSchema('Введите название').meta({
  title: 'Название набора — артикул или папка контента WB',
  description:
    'При создании — оно же последняя папка пути в бакете; переименование папку не меняет. ' +
    'В одной папке галереи не повторяется без учёта регистра',
  example: 'PK-010',
});

export const categoryNameSchema = folderNameSchema('Введите название подкатегории').meta({
  title: 'Название подкатегории',
  description: 'Общее для обоих разделов; без учёта регистра не повторяется',
  example: 'Джинсы',
});

export const gallerySectionSchema = z
  .enum(GALLERY_SECTIONS)
  .meta({ title: 'Раздел галереи', description: 'product — фото товара, wb — контент для WB' });

export const wbFolderSchema = z.enum(WB_FOLDERS).meta({
  title: 'Папка подкатегории в контенте WB',
  description: 'funnels — воронки, covers — обложки',
});

/** Где лежит набор: раздел, подкатегория и у контента WB — папка «Воронки» или «Обложки». */
export const photoSetLocationSchema = z
  .object({
    section: gallerySectionSchema,
    categoryId: z.uuid('Некорректный ID подкатегории').meta({ title: 'ID подкатегории' }),
    wbFolder: wbFolderSchema
      .nullable()
      .meta({ description: 'Только у раздела wb — там обязательна; у product — null' }),
  })
  .refine(({ section, wbFolder }) => (section === 'wb') === (wbFolder !== null), {
    message: 'Папка «Воронки» или «Обложки» — только в контенте WB, и там она обязательна',
    path: ['wbFolder'],
  });

export const createPhotoSetSchema = photoSetLocationSchema.safeExtend({ name: photoSetNameSchema });

/** Новое название набора: файлы остаются в прежней «папке» бакета. */
export const renamePhotoSetSchema = z.object({ name: photoSetNameSchema });

/** Подкатегория: создаётся и переименовывается сразу в обоих разделах. */
export const categoryBodySchema = z.object({ name: categoryNameSchema });

export const categorySchema = z.object({
  id: z.uuid().meta({ title: 'ID подкатегории' }),
  name: z.string().meta({ title: 'Название', example: 'Джинсы' }),
  setsCount: z.number().int().meta({ title: 'Сколько в ней наборов в обоих разделах' }),
});

export const photoSetSchema = z.object({
  id: z.uuid().meta({ title: 'ID набора' }),
  name: z.string().meta({ title: 'Название набора', example: 'PK-010' }),
  section: gallerySectionSchema,
  categoryId: z.uuid().meta({ title: 'ID подкатегории' }),
  wbFolder: wbFolderSchema.nullable(),
  path: z.array(z.string()).meta({
    title: 'Путь в галерее',
    description: 'Раздел, подкатегория, папка WB и название набора',
    example: ['Исходные фото товара', 'Джинсы', 'PK-010'],
  }),
  ownerLogin: z.string().meta({ title: 'Кто создал', example: 'admin' }),
  canManage: z.boolean().meta({
    title: 'Может ли текущий пользователь догружать и удалять фото, переименовать и удалить набор',
    description: 'Только администратор; остальные смотрят',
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
  categories: z.array(categorySchema).meta({ title: 'Подкатегории по названию' }),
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
  name: z.string().nullable().meta({
    title: 'Название генерации',
    description: 'null — у генераций, запущенных до появления названий',
    example: 'maria_19.11.2026_1763551234',
  }),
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

/** Что положить в архив: выбранные результаты или, без fileIds, все. */
export const createResultRunArchiveTicketSchema = z.object({
  fileIds: z
    .array(z.uuid('Некорректный ID результата'))
    .min(1, 'Не выбрано ни одного результата')
    .max(
      RESULT_ARCHIVE_MAX_PICKED_FILES,
      `В архиве — не больше ${RESULT_ARCHIVE_MAX_PICKED_FILES} результатов`,
    )
    .optional()
    .meta({ title: 'Только эти результаты', description: 'Нет — все результаты генерации' }),
});

/** Выбранные результаты любых генераций — одним архивом. */
export const createResultsArchiveTicketSchema = z.object({
  fileIds: z
    .array(z.uuid('Некорректный ID результата'))
    .min(1, 'Не выбрано ни одного результата')
    .max(
      RESULT_ARCHIVE_MAX_PICKED_FILES,
      `В архиве — не больше ${RESULT_ARCHIVE_MAX_PICKED_FILES} результатов`,
    )
    .meta({
      title: 'Какие результаты',
      description: 'Из одной генерации или из разных — у каждой генерации своя папка в архиве',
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

/** Отобранные фото набора — на удаление. */
export const deletePhotosSchema = z.object({
  photoIds: z
    .array(z.uuid('Некорректный ID фото'))
    .min(1, 'Не выбрано ни одного фото')
    .max(
      PHOTO_DELETE_BATCH_MAX_FILES,
      `За один запрос — не больше ${PHOTO_DELETE_BATCH_MAX_FILES} фото`,
    )
    .meta({ title: 'Какие фото удалить' }),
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
