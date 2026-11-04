import { createZodDto } from 'nestjs-zod';
import { resultFileDeletionResultSchema } from 'types/gallery/schemas';

export class ResultFileDeletionResultDto extends createZodDto(resultFileDeletionResultSchema) {}
