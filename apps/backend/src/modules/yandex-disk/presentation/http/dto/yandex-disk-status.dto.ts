import { createZodDto } from 'nestjs-zod';
import { yandexDiskStatusSchema } from 'types/yandex-disk/schemas';

export class YandexDiskStatusDto extends createZodDto(yandexDiskStatusSchema) {}
