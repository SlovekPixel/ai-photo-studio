import { Module } from '@nestjs/common';
import { ConfigModule } from '~/core/config/config.module';
import { DatabaseModule } from '~/core/database/database.module';
import { INTEGRATION_SECRETS_PORT } from '~/core/secrets/application/ports/integration-secrets.port';
import { SECRET_CIPHER_PORT } from '~/core/secrets/application/ports/secret-cipher.port';
import { SECRETS_REPOSITORY_PORT } from '~/core/secrets/application/ports/secrets-repository.port';
import { IntegrationSecretsService } from '~/core/secrets/application/services/integration-secrets.service';
import { AesGcmSecretCipherAdapter } from '~/core/secrets/infrastructure/adapters/aes-gcm-secret-cipher.adapter';
import { SqliteSecretsRepositoryAdapter } from '~/core/secrets/infrastructure/adapters/sqlite-secrets-repository.adapter';

/**
 * Ключи внешних сервисов за INTEGRATION_SECRETS_PORT: задаёт администратор в «Настройках» (modules/settings),
 * читают генерации (Comfy) и выгрузка на Яндекс Диск. В SQLite — зашифрованными SETTINGS_ENCRYPTION_KEY.
 */
@Module({
  imports: [ConfigModule, DatabaseModule],
  providers: [
    IntegrationSecretsService,
    { provide: INTEGRATION_SECRETS_PORT, useExisting: IntegrationSecretsService },
    { provide: SECRETS_REPOSITORY_PORT, useClass: SqliteSecretsRepositoryAdapter },
    { provide: SECRET_CIPHER_PORT, useClass: AesGcmSecretCipherAdapter },
  ],
  exports: [INTEGRATION_SECRETS_PORT, SECRET_CIPHER_PORT],
})
export class SecretsModule {}
