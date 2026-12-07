import type { z } from 'zod';
import type {
  changeAdminPasswordSchema,
  integrationNameSchema,
  integrationSchema,
  integrationsListSchema,
  saveIntegrationKeySchema,
  saveS3SettingsSchema,
  s3SettingsSchema,
} from './schemas';

export type IntegrationNameType = z.infer<typeof integrationNameSchema>;
export type IntegrationType = z.infer<typeof integrationSchema>;
export type IntegrationsListType = z.infer<typeof integrationsListSchema>;
export type SaveIntegrationKeyType = z.infer<typeof saveIntegrationKeySchema>;

export type ChangeAdminPasswordType = z.infer<typeof changeAdminPasswordSchema>;

export type SaveS3SettingsType = z.infer<typeof saveS3SettingsSchema>;
export type S3SettingsType = z.infer<typeof s3SettingsSchema>;
