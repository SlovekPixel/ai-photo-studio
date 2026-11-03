import { createZodDto } from 'nestjs-zod';
import { photoSetDetailsSchema } from 'types/gallery/schemas';

export class PhotoSetDetailsDto extends createZodDto(photoSetDetailsSchema) {}
