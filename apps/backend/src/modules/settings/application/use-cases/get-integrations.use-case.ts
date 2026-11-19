import { Inject, Injectable } from '@nestjs/common';
import type { IntegrationsListType } from 'types/settings';
import {
  type IIntegrationSecretsPort,
  INTEGRATION_SECRETS_PORT,
} from '~/core/secrets/application/ports/integration-secrets.port';
import { toIntegration } from '~/modules/settings/application/mappers/integration.mapper';

/** Ключи сервисов для «Настроек»: задан ли каждый, когда и кем изменён. */
@Injectable()
export class GetIntegrationsUseCase {
  constructor(
    @Inject(INTEGRATION_SECRETS_PORT)
    private readonly secrets: IIntegrationSecretsPort,
  ) {}

  async execute(): Promise<IntegrationsListType> {
    return { items: (await this.secrets.describe()).map(toIntegration) };
  }
}
