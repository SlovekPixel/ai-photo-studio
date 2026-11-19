import { createZodDto } from 'nestjs-zod';
import { startDiskUploadSchema } from 'types/yandex-disk/schemas';

export class StartDiskUploadDto extends createZodDto(startDiskUploadSchema) {}
