import type { SaveS3SettingsType } from 'types/settings';
import type { IValidatedConfigPort } from '~/core/config/application/ports/validated-config.port';

export const readS3Environment = (config: IValidatedConfigPort): SaveS3SettingsType => ({
  endpoint: config.get('STORAGE_S3_ENDPOINT').replace(/\/+$/, ''),
  region: config.get('STORAGE_S3_REGION'),
  bucket: config.get('STORAGE_S3_BUCKET'),
  accessKeyId: config.get('STORAGE_S3_ACCESS_KEY_ID'),
  secretAccessKey: config.get('STORAGE_S3_SECRET_ACCESS_KEY'),
});
