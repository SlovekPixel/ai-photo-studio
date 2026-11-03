import { createZodDto } from 'nestjs-zod';
import { createPhotoSetSchema } from 'types/gallery/schemas';

export class CreatePhotoSetDto extends createZodDto(createPhotoSetSchema) {}
