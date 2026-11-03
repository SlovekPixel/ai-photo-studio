import { createZodDto } from 'nestjs-zod';
import { storageUsageSchema } from 'types/gallery/schemas';

export class StorageUsageDto extends createZodDto(storageUsageSchema) {}
