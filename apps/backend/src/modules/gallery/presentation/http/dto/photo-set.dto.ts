import { createZodDto } from 'nestjs-zod';
import { photoSetSchema } from 'types/gallery/schemas';

export class PhotoSetDto extends createZodDto(photoSetSchema) {}
