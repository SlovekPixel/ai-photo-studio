import { createZodDto } from 'nestjs-zod';
import { deletePhotosSchema } from 'types/gallery/schemas';

export class DeletePhotosDto extends createZodDto(deletePhotosSchema) {}
