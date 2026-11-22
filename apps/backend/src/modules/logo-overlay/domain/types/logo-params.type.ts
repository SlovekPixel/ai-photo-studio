import { z } from 'zod';

export const logoRunParamSchema = z.object({
  id: z.uuid('Некорректный ID запуска').meta({ title: 'ID запуска' }),
});

export const logoFileParamSchema = logoRunParamSchema.extend({
  fileId: z.uuid('Некорректный ID фото').meta({ title: 'ID фото' }),
});

export type LogoRunParamType = z.infer<typeof logoRunParamSchema>;
export type LogoFileParamType = z.infer<typeof logoFileParamSchema>;
