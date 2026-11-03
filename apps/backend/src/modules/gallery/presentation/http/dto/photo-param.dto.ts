import { createZodDto } from 'nestjs-zod';
import { photoParamSchema } from '~/modules/gallery/domain/types/photo-set-params.type';

export class PhotoParamDto extends createZodDto(photoParamSchema) {}
