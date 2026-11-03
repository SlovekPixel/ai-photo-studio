import { createZodDto } from 'nestjs-zod';
import { photoSetsListSchema } from 'types/gallery/schemas';

export class PhotoSetsListDto extends createZodDto(photoSetsListSchema) {}
