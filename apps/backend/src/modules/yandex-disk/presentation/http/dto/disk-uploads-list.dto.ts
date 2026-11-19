import { createZodDto } from 'nestjs-zod';
import { diskUploadsListSchema } from 'types/yandex-disk/schemas';

export class DiskUploadsListDto extends createZodDto(diskUploadsListSchema) {}
