import {
  GENERATION_INPUT_FIELDS,
  GENERATION_WORKFLOWS,
  PROMPT_MAX_LENGTH,
  UPSCALE_MAX_WIDTH,
} from 'constants/generations';
import { z } from 'zod';
import { createPageSchema, paginationQuerySchema } from '../common/schemas';

export const generationWorkflowSchema = z
  .enum(GENERATION_WORKFLOWS)
  .meta({ title: 'Сценарий генерации', example: 'gpt-covers' });

// --- Запуск. Поля форм с файлами приходят multipart — поэтому всё строками

/** Набор галереи: его фото — исходники, в его results/ ложатся результаты. */
const photoSetIdSchema = (requiredMessage: string) =>
  z.uuid(requiredMessage).meta({ example: '0b9d6a3e-6f3c-4a59-9a8f-2f8f7f0d1c11' });

const promptSchema = z
  .string()
  .trim()
  .min(1, 'Введите промпт')
  .max(PROMPT_MAX_LENGTH, `Промпт — не длиннее ${PROMPT_MAX_LENGTH} символов`)
  .meta({ title: 'Промпт' });

/** Обложки: базовое изображение (файл baseImage) + каждое фото набора. */
export const coversGenerationSchema = z.object({
  setId: photoSetIdSchema('Выберите набор с фотографиями').meta({
    title: 'Набор с фотографиями: результаты — в его results/',
  }),
  prompt: promptSchema,
});

/** Адаптив воронки: каждое фото набора 1 с каждым фото набора 2. */
export const funnelAdaptiveGenerationSchema = z.object({
  firstSetId: photoSetIdSchema('Выберите первый набор').meta({
    title: 'Набор 1: по именам его фото раскладываются результаты',
  }),
  secondSetId: photoSetIdSchema('Выберите второй набор').meta({ title: 'Набор 2' }),
  prompt: promptSchema,
});

/** Воронка: одно-два изображения (файлы image1, image2) и несколько промптов. */
export const funnelGenerationSchema = z.object({
  prompts: z
    .string()
    .trim()
    .min(1, 'Введите промпты, разделённые пустой строкой')
    .max(PROMPT_MAX_LENGTH, `Промпты — не длиннее ${PROMPT_MAX_LENGTH} символов`)
    .meta({ title: 'Промпты, разделённые пустой строкой' }),
  setId: photoSetIdSchema('Выберите набор для результатов').meta({
    title: 'Набор, в results/ которого лягут результаты',
  }),
});

export const upscaleGenerationSchema = z.object({
  setId: photoSetIdSchema('Выберите набор с фотографиями').meta({
    title: 'Набор с исходными изображениями: результаты — в его results/',
  }),
  width: z
    .number('Введите ширину')
    .int('Ширина — целое число')
    .min(1, 'Ширина должна быть положительным числом')
    .max(UPSCALE_MAX_WIDTH, `Ширина — не больше ${UPSCALE_MAX_WIDTH}`)
    .meta({ title: 'Минимальная ширина итогового изображения', example: 3000 }),
});

/**
 * Точечная правка одного результата генерации: результат с промптом уходит в модель,
 * а правленый файл ложится в папку той же генерации рядом с исходным — <имя>_edit1.png.
 */
export const editGenerationSchema = z.object({
  runId: z.uuid('Некорректный ID генерации').meta({
    title: 'Генерация, чей результат правится',
    description: 'Правка ляжет в её папку в results/ набора',
  }),
  fileId: z.uuid('Некорректный ID результата').meta({ title: 'Результат, который правится' }),
  prompt: promptSchema.meta({
    title: 'Что поменять',
    example: 'Убери надпись в правом верхнем углу, остальное не трогай',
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

/** Что ушло на вход задачи: фото набора, изображение из формы или результат генерации (у правки). */
export const generationSourceSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('photo'),
      setId: z.uuid(),
      setName: z.string().meta({ title: 'Набор — на момент запуска', example: 'Осень 2026' }),
      photoId: z.uuid(),
      name: z.string().meta({ title: 'Имя фото', example: 'IMG_0001.jpg' }),
    })
    .meta({
      title: 'Фото набора',
      description: 'Файл — GET /photo-sets/{setId}/photos/{photoId}, пока набор не удалили',
    }),
  z.object({ kind: z.literal('input'), field: generationInputFieldSchema }).meta({
    title: 'Изображение из формы',
    description: 'Файл — GET /generations/jobs/{id}/inputs/{field}',
  }),
  z
    .object({
      kind: z.literal('result'),
      setId: z.uuid(),
      setName: z.string().meta({ title: 'Набор — на момент запуска', example: 'Осень 2026' }),
      runId: z.uuid().meta({ title: 'Генерация, чей это результат' }),
      fileId: z.uuid(),
      name: z.string().meta({
        title: 'Путь результата в папке генерации',
        example: 'IMG_0001_00001_.png',
      }),
    })
    .meta({
      title: 'Результат генерации',
      description:
        'Вход правки. Файл — GET /photo-sets/{setId}/runs/{runId}/files/{fileId}, пока его не удалили',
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
      'Обычно — сама генерация. У правки — генерация, чей результат правили: правка ложится в её папку. ' +
      'Результаты в галерее — ?set={setId}&run={runId}',
  }),
  folder: z.string().nullable().meta({
    title: 'Папка генерации в results/ набора',
    description: 'Появляется, когда генерация начала выполняться; null — ещё в очереди',
    example: 'gpt-covers_2026-11-01_14-05-07',
  }),
});

export const generationJobSummarySchema = z.object({
  id: z.uuid(),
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
  canManage: z.boolean().meta({
    title: 'Может ли текущий пользователь остановить и удалить генерацию',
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
