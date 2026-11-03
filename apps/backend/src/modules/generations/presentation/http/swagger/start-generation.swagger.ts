import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation } from '@nestjs/swagger';
import {
  GENERATION_CONCURRENCY,
  GENERATION_WORKFLOW_TITLES,
  type GenerationWorkflowName,
  IMAGE_MAX_SIZE_MB,
} from 'constants/generations';
import { z } from 'zod';
import { START_ERRORS } from '~/modules/generations/presentation/http/swagger/generation-errors';
import { ApiDefaultErrorsResponse } from '~/shared/swagger/api-default-errors-response';

// SchemaObject не экспортируется из @nestjs/swagger — берём его из параметров ApiBody
type BodySchemaType = Extract<Parameters<typeof ApiBody>[0], { schema: unknown }>['schema'];

interface StartGenerationSwaggerOptionsType {
  description: string;
  /** Для multipart-формы: поля из zod-схемы и поля-файлы (true — обязательный). */
  multipart?: { schema: z.ZodObject; files: Record<string, boolean> };
}

/** Тело multipart-формы для Swagger: текстовые поля из схемы и файлы. */
const toMultipartSchema = ({
  schema,
  files,
}: NonNullable<StartGenerationSwaggerOptionsType['multipart']>): BodySchemaType => {
  const json = z.toJSONSchema(schema, { io: 'input' }) as {
    properties?: Record<string, BodySchemaType>;
    required?: string[];
  };

  return {
    type: 'object',
    required: [
      ...(json.required ?? []),
      ...Object.entries(files).flatMap(([name, required]) => (required ? [name] : [])),
    ],
    properties: {
      ...json.properties,
      ...Object.fromEntries(
        Object.keys(files).map((name) => [
          name,
          {
            type: 'string',
            format: 'binary',
            description: `PNG, JPEG или WebP до ${IMAGE_MAX_SIZE_MB} МБ`,
          },
        ]),
      ),
    },
  };
};

export const StartGenerationSwagger = (
  workflow: GenerationWorkflowName,
  { description, multipart }: StartGenerationSwaggerOptionsType,
) =>
  applyDecorators(
    ApiOperation({
      summary: `Запустить: ${GENERATION_WORKFLOW_TITLES[workflow]}`,
      description:
        `${description} Результаты — в results/<папка генерации>/ набора. ` +
        `Генерация встаёт в очередь: выполняются по одной, в каждой — по ${GENERATION_CONCURRENCY} задач Comfy Cloud сразу. ` +
        'Ответ приходит сразу; место в очереди и ход — в GET /api/generations/jobs/{id}/events. ' +
        'У пользователя одна генерация в очереди или в работе.',
    }),
    ApiBearerAuth(),
    ...(multipart
      ? [ApiConsumes('multipart/form-data'), ApiBody({ schema: toMultipartSchema(multipart) })]
      : []),
    ...ApiDefaultErrorsResponse(START_ERRORS),
  );
