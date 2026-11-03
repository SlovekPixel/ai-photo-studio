import { Module } from '@nestjs/common';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';
import { ZodValidatedConfigAdapter } from '~/core/config/infrastructure/adapters/zod-validated-config.adapter';

@Module({
  providers: [
    {
      provide: VALIDATED_CONFIG_PORT,
      useFactory: (): IValidatedConfigPort =>
        new ZodValidatedConfigAdapter(process.env, { production: import.meta.env.PROD }),
    },
  ],
  exports: [VALIDATED_CONFIG_PORT],
})
export class ConfigModule {}
