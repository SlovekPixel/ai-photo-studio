import { createZodDto } from 'nestjs-zod';
import { diskUploadPreviewSchema } from 'types/yandex-disk/schemas';

export class DiskUploadPreviewDto extends createZodDto(diskUploadPreviewSchema) {}
