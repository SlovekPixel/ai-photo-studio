import { createZodDto } from 'nestjs-zod';
import { saveIntegrationKeySchema } from 'types/settings/schemas';

export class SaveIntegrationKeyDto extends createZodDto(saveIntegrationKeySchema) {}
