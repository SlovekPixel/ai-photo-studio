import { Inject, Injectable } from '@nestjs/common';
import type { IntegrationName } from 'constants/settings';
import type { AuthUserType } from 'types/auth';
import type { IntegrationType } from 'types/settings';
import {
  type IIntegrationSecretsPort,
  INTEGRATION_SECRETS_PORT,
} from '~/core/secrets/application/ports/integration-secrets.port';
import { toIntegration } from '~/modules/settings/application/mappers/integration.mapper';

/**
 * Удалить ключ сервиса: генерация (без ключа Comfy) или выгрузка на Диск (без токена) становятся недоступны
 * сразу. Идущая генерация или выгрузка на следующем запросе к сервису остановится с понятной причиной.
 */
@Injectable()
export class DeleteIntegrationKeyUseCase {
  constructor(
    @Inject(INTEGRATION_SECRETS_PORT)
    private readonly secrets: IIntegrationSecretsPort,
  ) {}

  async execute(name: IntegrationName, admin: AuthUserType): Promise<IntegrationType> {
    return toIntegration(await this.secrets.remove(name, admin.login));
  }
}
