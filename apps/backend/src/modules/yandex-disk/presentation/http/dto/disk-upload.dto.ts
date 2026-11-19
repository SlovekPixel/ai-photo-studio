import { createZodDto } from 'nestjs-zod';
import { diskUploadSchema } from 'types/yandex-disk/schemas';

export class DiskUploadDto extends createZodDto(diskUploadSchema) {}
