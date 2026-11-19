import { createZodDto } from 'nestjs-zod';
import { integrationParamSchema } from '~/modules/settings/domain/types/integration-param.type';

export class IntegrationParamDto extends createZodDto(integrationParamSchema) {}
