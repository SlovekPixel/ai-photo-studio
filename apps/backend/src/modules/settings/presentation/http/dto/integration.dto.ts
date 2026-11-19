import { createZodDto } from 'nestjs-zod';
import { integrationSchema } from 'types/settings/schemas';

export class IntegrationDto extends createZodDto(integrationSchema) {}
