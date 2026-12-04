import {
  GENERATION_INPUT_FIELDS,
  GENERATION_MODEL_VERSIONS,
  GENERATION_WORKFLOWS,
  MIXED_SOURCE_MAX_PHOTOS,
  PROMPT_MAX_LENGTH,
  RERUN_MAX_TASKS,
  UPSCALE_MAX_WIDTH,
} from 'constants/generations';
import { z } from 'zod';
import { createPageSchema, paginationQuerySchema } from '../common/schemas';

export const generationWorkflowSchema = z
  .enum(GENERATION_WORKFLOWS)
  .meta({ title: 'Сценарий генерации', example: 'gpt-covers' });

const generationModelSchema = z
  .enum(GENERATION_MODEL_VERSIONS, 'Неизвестная версия модели')
  .optional()
  .meta({ title: 'Версия модели', description: 'По умолчанию используется модель сценария' });

// --- Запуск. Поля форм с файлами приходят multipart — поэтому всё строками

/** Набор галереи: его фото — исходники, в его results/ ложатся результаты. */
const photoSetIdSchema = (requiredMessage: string) =>
  z.uuid(requiredMessage).meta({ example: '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11' });

/**
 * Отобранные фото набора — генерация берёт только их, а не весь набор. В multipart-форме
 * приходят строкой через запятую. Нет — весь набор.
 */
const photoIdsSchema = z
  .preprocess(
    (value) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value),
    z.array(z.uuid('Некорректный ID фото')).min(1, 'Не выбрано ни одного фото'),
  )
  .optional()
  .meta({ title: 'Только эти фото набора', description: 'Нет — все фото набора' });

const sourcePhotoIdsSchema = z
  .preprocess(
    (value) => (typeof value === 'string' ? value.split(',') : value),
    z
      .array(z.uuid('Некорректный ID фото'))
      .min(1, 'Не выбрано ни одного фото')
      .max(MIXED_SOURCE_MAX_PHOTOS, `В подборке может быть до ${MIXED_SOURCE_MAX_PHOTOS} фото`),
  )
  .optional()
  .meta({ title: 'Выбранные фото из разных наборов' });

/** Изображение формы из галереи вместо загружаемого файла: ID фото любого набора. */
const galleryImageSchema = (title: string) =>
  z
    .uuid('Некорректный ID фото')
    .optional()
    .meta({ title, description: 'Вместо файла: фото из галереи' });

const promptSchema = z
  .string()
  .trim()
  .min(1, 'Введите промпт')
  .max(PROMPT_MAX_LENGTH, `Промпт — не длиннее ${PROMPT_MAX_LENGTH} символов`)
  .meta({ title: 'Промпт' });

/** Обложки: базовое изображение (файл baseImage или фото галереи) + каждое фото набора. */
export const coversGenerationSchema = z.object({
  model: generationModelSchema,
  setId: photoSetIdSchema('Выберите набор с фотографиями').meta({
    title: 'Набор с фотографиями: результаты — в его results/',
  }),
  photoIds: photoIdsSchema,
  sourcePhotoIds: sourcePhotoIdsSchema,
  baseImagePhotoId: galleryImageSchema('Базовое изображение из галереи'),
  prompt: promptSchema,
});

/** Адаптив воронки: каждое фото набора 1 с каждым фото набора 2. */
export const funnelAdaptiveGenerationSchema = z.object({
  model: generationModelSchema,
  firstSetId: photoSetIdSchema('Выберите первый набор').meta({
    title: 'Набор 1',
    description: 'Фото из раздела «Исходный контент для WB»',
  }),
  firstPhotoIds: photoIdsSchema,
  firstSourcePhotoIds: sourcePhotoIdsSchema,
  secondSetId: photoSetIdSchema('Выберите второй набор').meta({
    title: 'Набор 2',
    description:
      'Фото из раздела «Исходные фото товара». Артикул определяет папку на Яндекс Диске.',
  }),
  secondPhotoIds: photoIdsSchema,
  secondSourcePhotoIds: sourcePhotoIdsSchema,
  prompt: promptSchema,
});

/** Воронка: одно-два изображения (файлы image1, image2 или фото галереи) и несколько промптов. */
export const funnelGenerationSchema = z.object({
  model: generationModelSchema,
  prompts: z
    .string()
    .trim()
    .min(1, 'Введите промпты, разделённые пустой строкой')
    .max(PROMPT_MAX_LENGTH, `Промпты — не длиннее ${PROMPT_MAX_LENGTH} символов`)
    .meta({ title: 'Промпты, разделённые пустой строкой' }),
  setId: photoSetIdSchema('Некорректный ID набора').optional().meta({
    title: 'Набор для результатов (для совместимости)',
    description: 'При отсутствии ID результаты доступны в ленте и истории креативной воронки',
  }),
  image1PhotoId: galleryImageSchema('Изображение 1 из галереи'),
  image2PhotoId: galleryImageSchema('Изображение 2 из галереи'),
});

export const upscaleGenerationSchema = z.object({
  setId: photoSetIdSchema('Выберите набор с фотографиями').meta({
    title: 'Набор с исходными изображениями: результаты — в его results/',
  }),
  photoIds: photoIdsSchema,
  sourcePhotoIds: sourcePhotoIdsSchema,
  width: z
    .number('Введите ширину')
    .int('Ширина — целое число')
    .min(1, 'Ширина должна быть положительным числом')
    .max(UPSCALE_MAX_WIDTH, `Ширина — не больше ${UPSCALE_MAX_WIDTH}`)
    .meta({ title: 'Минимальная ширина итогового изображения', example: 3000 }),
});

const itemIndexSchema = z
  .number('Некорректный номер задачи')
  .int('Некорректный номер задачи')
  .min(0, 'Некорректный номер задачи');

/**
 * Перезапуск выбранных задач закончившейся генерации с другим промптом: тот же сценарий, те же
 * изображения и настройки. Результаты ложатся в папку той же генерации рядом с прежними.
 */
export const rerunTasksSchema = z.object({
  itemIndexes: z
    .array(itemIndexSchema)
    .min(1, 'Не выбрано ни одной задачи')
    .max(RERUN_MAX_TASKS, `За раз — не больше ${RERUN_MAX_TASKS} задач`)
    .meta({ title: 'Номера задач в генерации, с 0', example: [0, 2] }),
  prompt: promptSchema.meta({
    title: 'Новый промпт задач',
    example: 'Перекрась водолазку в тёмно-синий, остальное не меняй',
  }),
});

// --- Задача генерации и её ход

export const generationItemStatusSchema = z
  .enum(['pending', 'uploading', 'queued', 'running', 'saving', 'done', 'failed', 'skipped'])
  .meta({
    title: 'Статус задачи',
    description:
      'pending — ждёт очереди; uploading — изображения грузятся в ComfyUI; queued — в очереди ComfyUI; ' +
      'running — выполняется; saving — результат сохраняется; skipped — не запущена из-за остановки',
  });

export const generationJobStatusSchema = z
  .enum(['queued', 'running', 'stopping', 'completed', 'stopped', 'failed'])
  .meta({
    title: 'Статус генерации',
    description:
      'queued — ждёт в очереди: генерации выполняются по очереди, номер — в queuePosition; ' +
      'stopping — запрошена остановка: запущенные задачи дорабатывают, новые не начинаются; ' +
      'completed — все задачи отработали (часть могла завершиться ошибкой); failed — генерация прервана ошибкой',
  });

export const generationErrorSchema = z.object({
  message: z
    .string()
    .meta({ title: 'Что случилось', example: 'На аккаунте Comfy закончились кредиты' }),
  details: z.string().optional().meta({ title: 'Подробности и что делать' }),
});

export const generationInputFieldSchema = z
  .enum(GENERATION_INPUT_FIELDS)
  .meta({ title: 'Изображение из формы запуска' });

/** Что ушло на вход задачи: фото набора или изображение из формы. */
export const generationSourceSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('photo'),
      sourceFolder: z.string().optional(),
      setId: z.uuid(),
      setName: z.string().meta({ title: 'Набор — на момент запуска', example: 'Осень 2026' }),
      photoId: z.uuid(),
      name: z.string().meta({ title: 'Имя фото', example: 'IMG_0001.jpg' }),
    })
    .meta({
      title: 'Фото набора',
      description: 'Файл — GET /photo-sets/{setId}/photos/{photoId}, пока набор не удалили',
    }),
  z
    .object({
      kind: z.literal('input'),
      field: generationInputFieldSchema,
      sourceFolder: z.string().optional(),
    })
    .meta({
      title: 'Изображение из формы',
      description: 'Файл — GET /generations/jobs/{id}/inputs/{field}',
    }),
]);

export const generationItemResultSchema = z.object({
  name: z.string().meta({
    title: 'Путь результата в папке генерации',
    example: 'IMG_0001_00001_.png',
  }),
  fileId: z.uuid().nullable().meta({
    title: 'ID сохранённого результата',
    description:
      'Файл — GET /photo-sets/{results.setId}/runs/{results.runId}/files/{fileId}; null — ещё не сохранён, не получился или удалён',
  }),
  deleted: z.boolean().meta({
    title: 'Результат удалён',
    description:
      'Удалили один этот результат: DELETE /generations/jobs/{id}/results/{fileId}. Задача в истории остаётся',
  }),
});

export const generationItemSchema = z.object({
  label: z.string().meta({ title: 'Задача', example: 'photo_01.jpg' }),
  status: generationItemStatusSchema,
  error: generationErrorSchema.nullable(),
  prompt: z.string().nullable().meta({
    title: 'Свой промпт задачи',
    description: 'Только у воронки; у остальных сценариев промпт общий — prompt генерации',
  }),
  sources: z.array(generationSourceSchema).meta({ title: 'Что ушло на вход' }),
  result: generationItemResultSchema.nullable().meta({
    title: 'Результат',
    description: 'null — у генераций, записанных до появления истории',
  }),
});

export const generationCountsSchema = z.object({
  total: z.number().int(),
  pending: z.number().int().meta({ title: 'Ждут очереди' }),
  active: z.number().int().meta({ title: 'В работе' }),
  done: z.number().int().meta({ title: 'Готово' }),
  failed: z.number().int().meta({ title: 'С ошибкой' }),
  skipped: z.number().int().meta({ title: 'Не запущены' }),
});

export const generationResultsSchema = z.object({
  setId: z.uuid().meta({ title: 'Набор, в который ложатся результаты' }),
  setName: z.string().meta({ example: 'Осень 2026' }),
  runId: z.uuid().meta({
    title: 'Генерация, в чьей папке лежат результаты',
    description:
      'Обычно — сама генерация. У перезапуска задачи — генерация, чью задачу перезапустили: ' +
      'результат ложится в её папку. Результаты в галерее — ?set={setId}&run={runId}',
  }),
  folder: z.string().nullable().meta({
    title: 'Папка генерации в results/ набора',
    description: 'Появляется, когда генерация начала выполняться; null — ещё в очереди',
    example: 'gpt-covers_2026-11-01_14-05-07',
  }),
});

export const generationJobSummarySchema = z.object({
  model: generationModelSchema,
  id: z.uuid(),
  name: z
    .string()
    .nullable()
    .meta({
      title: 'Название генерации',
      description:
        'Присваивается при запуске: <ник>_<дд.мм.гггг>_<время в секундах>; ' +
        'null — у генераций, запущенных до появления названий',
      example: 'maria_19.11.2026_1763551234',
    }),
  workflow: generationWorkflowSchema,
  status: generationJobStatusSchema,
  queuePosition: z.number().int().nullable().meta({
    title: 'Место в очереди, с 1',
    description: 'Только у генераций в очереди; у остальных — null',
  }),
  ownerLogin: z.string().meta({ title: 'Кто запустил' }),
  results: generationResultsSchema,
  createdAt: z.iso.datetime(),
  startedAt: z.iso.datetime().nullable().meta({ title: 'Когда началось выполнение' }),
  finishedAt: z.iso.datetime().nullable(),
  error: generationErrorSchema.nullable().meta({ title: 'Ошибка, прервавшая генерацию' }),
  counts: generationCountsSchema,
  prompt: z.string().nullable().meta({
    title: 'Общий промпт',
    description: 'У воронки — null: промпт у каждой задачи свой; у апскейла промпта нет',
  }),
  width: z.number().int().nullable().meta({ title: 'Минимальная ширина — только у апскейла' }),
  rerunOf: z
    .object({
      jobId: z.uuid().meta({ title: 'Генерация, чьи задачи перезапустили' }),
      itemIndexes: z.array(z.number().int()).meta({ title: 'Номера задач в ней, с 0' }),
    })
    .nullable()
    .meta({
      title: 'Перезапуск задач другой генерации',
      description:
        'Те же задачи с другим промптом: POST /generations/jobs/{jobId}/rerun. null — обычная генерация',
    }),
  canManage: z.boolean().meta({
    title: 'Может ли текущий пользователь остановить, удалить генерацию и перезапускать её задачи',
    description: 'Автор и администратор; смотрят генерации все вошедшие',
  }),
});

export const generationInputSchema = z.object({
  field: generationInputFieldSchema,
  name: z.string().meta({ title: 'Имя файла у пользователя', example: 'base.png' }),
  size: z.number().int().meta({ title: 'Размер, байт' }),
});

export const generationJobSchema = generationJobSummarySchema.extend({
  inputs: z.array(generationInputSchema).meta({
    title: 'Изображения из формы',
    description: 'Хранятся вместе с генерацией, занимают место в общем лимите хранилища',
  }),
  items: z.array(generationItemSchema),
});

export const generationJobsQuerySchema = paginationQuerySchema.extend({
  workflow: generationWorkflowSchema.optional().meta({ title: 'Только этот сценарий' }),
  excludeWorkflow: generationWorkflowSchema.optional().meta({ title: 'Исключить сценарий' }),
  status: generationJobStatusSchema.optional().meta({ title: 'Только с этим статусом' }),
  mine: z.stringbool().optional().meta({ title: 'Только свои' }),
});

export const generationJobsPageSchema = createPageSchema(generationJobSummarySchema);

/**
 * События SSE-потока задачи: сначала снимок целиком, потом изменения —
 * сводка задачи и только изменившиеся элементы (по индексу).
 */
export const generationJobEventSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('snapshot'), job: generationJobSchema }),
  z.object({
    type: z.literal('update'),
    job: generationJobSummarySchema,
    items: z.array(z.object({ index: z.number().int(), item: generationItemSchema })),
  }),
]);

// --- Доступность ComfyUI

export const comfyServiceStatusSchema = z.object({
  ok: z.boolean(),
  message: z.string().meta({ example: 'Comfy Cloud доступен, ключ принят' }),
});

export const generationsStatusSchema = z.object({
  apiKeyConfigured: z.boolean().meta({ title: 'Задан ли COMFYUI_API_KEY' }),
  cloud: comfyServiceStatusSchema,
  queueAvailable: z.boolean().meta({
    title: 'Отвечает ли очередь генераций (Redis)',
    description: 'false — Redis недоступен: генерацию не поставить в очередь',
  }),
});
