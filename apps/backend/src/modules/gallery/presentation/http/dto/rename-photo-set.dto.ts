import { createZodDto } from 'nestjs-zod';
import { renamePhotoSetSchema } from 'types/gallery/schemas';

export class RenamePhotoSetDto extends createZodDto(renamePhotoSetSchema) {}
