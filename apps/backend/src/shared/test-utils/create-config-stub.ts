import type { IValidatedConfigPort } from '~/core/config/application/ports/validated-config.port';
import { configSchema, type ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';

/** Конфиг с дефолтами из схемы и точечными переопределениями — без process.env. */
export const createConfigStub = (
  overrides: Partial<ConfigSchemaType> = {},
): IValidatedConfigPort => {
  const config: ConfigSchemaType = { ...configSchema.parse({}), ...overrides };

  return { get: (key) => config[key] };
};
