import { SVG_LOGO_MIN_HEIGHT } from 'constants/logo-overlay';
import { z } from 'zod';
import { photoSchema, rejectedPhotoSchema, storageUsageSchema } from '../gallery/schemas';

export const logoRunKindSchema = z.enum(['logo', 'svg']);

const unitInterval = (min = 0) =>
  z.string().trim().min(1).transform(Number).pipe(z.number().min(min).max(1));

export const svgPlacementQuerySchema = z.object({
  height: unitInterval(SVG_LOGO_MIN_HEIGHT),
  x: unitInterval(),
  y: unitInterval(),
});

export const logoRunSchema = z.object({
  id: z.string().meta({ title: 'ID запуска' }),
  name: z.string().meta({
    title: 'Название запуска',
    description:
      'Присваивается при создании: <ник>_<дд.мм.гггг>_<время в секундах>; им назван архив',
    example: 'maria_22.11.2026_1763800000',
  }),
  ownerLogin: z.string().meta({ title: 'Кто запустил' }),
  kind: logoRunKindSchema.optional(),
  filesCount: z.number().int().meta({ title: 'Сколько фото с логотипом' }),
  totalBytes: z.number().int().meta({ title: 'Сколько они занимают' }),
  createdAt: z.iso.datetime(),
});

export const logoRunsListSchema = z.object({
  items: z.array(logoRunSchema).meta({
    title: 'Запуски, новые первыми',
    description: 'Пользователю — свои, администратору — всех',
  }),
});

export const logoRunDetailsSchema = logoRunSchema.extend({
  files: z.array(photoSchema).meta({ title: 'Фото с логотипом по имени' }),
});

export const logoPhotosResultSchema = z.object({
  run: logoRunSchema,
  processed: z.array(photoSchema).meta({ title: 'Фото с логотипом из этой части' }),
  rejected: z.array(rejectedPhotoSchema).meta({ title: 'Что не обработано и почему' }),
  usage: storageUsageSchema,
});

export const deleteLogoFilesSchema = z.object({
  fileIds: z
    .array(z.uuid('Некорректный ID фото'))
    .min(1, 'Не выбрано ни одного фото')
    .max(200, 'За раз — не больше 200 фото')
    .meta({ title: 'Какие фото удалить' }),
});

export const logoArchiveTicketRequestSchema = z.object({
  fileIds: z
    .array(z.uuid('Некорректный ID фото'))
    .min(1, 'Не выбрано ни одного фото')
    .max(200, 'В архиве — не больше 200 фото')
    .optional()
    .meta({ title: 'Только эти фото', description: 'Нет — весь запуск' }),
});

export const logoStorageResultSchema = z.object({ usage: storageUsageSchema });
