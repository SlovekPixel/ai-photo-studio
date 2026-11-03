import type { ConfigSchemaType } from '~/core/config/domain/schemas/config.schema';

export const VALIDATED_CONFIG_PORT = Symbol('IValidatedConfigPort');

export interface IValidatedConfigPort {
  get<T extends keyof ConfigSchemaType>(key: T): ConfigSchemaType[T];
}
