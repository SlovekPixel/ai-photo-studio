import { createZodDto } from 'nestjs-zod';
import { resultFileParamSchema } from '~/modules/gallery/domain/types/photo-set-params.type';

export class ResultFileParamDto extends createZodDto(resultFileParamSchema) {}
