import type { z } from 'zod';
import type {
  integrationNameSchema,
  integrationSchema,
  integrationsListSchema,
  saveIntegrationKeySchema,
} from './schemas';

export type IntegrationNameType = z.infer<typeof integrationNameSchema>;
export type IntegrationType = z.infer<typeof integrationSchema>;
export type IntegrationsListType = z.infer<typeof integrationsListSchema>;
export type SaveIntegrationKeyType = z.infer<typeof saveIntegrationKeySchema>;
