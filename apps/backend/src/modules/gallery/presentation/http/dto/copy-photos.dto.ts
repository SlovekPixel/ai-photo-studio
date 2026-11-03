import { createZodDto } from 'nestjs-zod';
import { copyPhotosSchema } from 'types/gallery/schemas';

export class CopyPhotosDto extends createZodDto(copyPhotosSchema) {}
