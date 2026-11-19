import type { Response } from 'express';
import type { AuthUserType } from 'types/auth';
import type { IntegrationsListType, IntegrationType, SaveIntegrationKeyType } from 'types/settings';
import type { IntegrationParamType } from '~/modules/settings/domain/types/integration-param.type';

export interface ISettingsControllerPort {
  getIntegrations(): Promise<IntegrationsListType>;
  saveKey(
    param: IntegrationParamType,
    body: SaveIntegrationKeyType,
    user: AuthUserType,
    response: Response,
  ): Promise<IntegrationType>;
  deleteKey(
    param: IntegrationParamType,
    user: AuthUserType,
    response: Response,
  ): Promise<IntegrationType>;
}
