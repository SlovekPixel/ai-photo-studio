import { createZodDto } from 'nestjs-zod';
import { resultRunParamSchema } from '~/modules/gallery/domain/types/photo-set-params.type';

export class ResultRunParamDto extends createZodDto(resultRunParamSchema) {}
