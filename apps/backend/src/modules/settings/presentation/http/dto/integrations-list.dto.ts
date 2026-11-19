import { createZodDto } from 'nestjs-zod';
import { integrationsListSchema } from 'types/settings/schemas';

export class IntegrationsListDto extends createZodDto(integrationsListSchema) {}
