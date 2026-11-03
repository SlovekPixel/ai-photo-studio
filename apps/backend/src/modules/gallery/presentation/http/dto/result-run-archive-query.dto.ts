import { createZodDto } from 'nestjs-zod';
import { resultRunArchiveQuerySchema } from '~/modules/gallery/domain/types/photo-set-params.type';

export class ResultRunArchiveQueryDto extends createZodDto(resultRunArchiveQuerySchema) {}
