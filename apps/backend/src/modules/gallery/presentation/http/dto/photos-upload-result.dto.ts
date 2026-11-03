import { createZodDto } from 'nestjs-zod';
import { photosUploadResultSchema } from 'types/gallery/schemas';

export class PhotosUploadResultDto extends createZodDto(photosUploadResultSchema) {}
