import { createZodDto } from 'nestjs-zod';
import { photoDeletionResultSchema } from 'types/gallery/schemas';

export class PhotoDeletionResultDto extends createZodDto(photoDeletionResultSchema) {}
