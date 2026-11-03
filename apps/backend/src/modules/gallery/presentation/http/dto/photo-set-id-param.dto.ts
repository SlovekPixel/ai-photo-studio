import { createZodDto } from 'nestjs-zod';
import { photoSetIdParamSchema } from '~/modules/gallery/domain/types/photo-set-params.type';

export class PhotoSetIdParamDto extends createZodDto(photoSetIdParamSchema) {}
