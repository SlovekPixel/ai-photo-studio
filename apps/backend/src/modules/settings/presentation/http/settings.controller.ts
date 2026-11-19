import { Body, Controller, Delete, Get, HttpStatus, Param, Put, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { INTEGRATION_TITLES } from 'constants/settings';
import type { Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUserType } from 'types/auth';
import type { IntegrationsListType, IntegrationType } from 'types/settings';
import { CurrentUser } from '~/core/auth/presentation/http/decorators/current-user.decorator';
import { IsAdmin } from '~/core/auth/presentation/http/decorators/is-admin.decorator';
import { setLogComment } from '~/core/logger/presentation/http/helpers/request-log';
import type { ISettingsControllerPort } from '~/modules/settings/application/port/settings.controller.port';
import { DeleteIntegrationKeyUseCase } from '~/modules/settings/application/use-cases/delete-integration-key.use-case';
import { GetIntegrationsUseCase } from '~/modules/settings/application/use-cases/get-integrations.use-case';
import { SaveIntegrationKeyUseCase } from '~/modules/settings/application/use-cases/save-integration-key.use-case';
import { IntegrationParamDto } from '~/modules/settings/presentation/http/dto/integration-param.dto';
import { IntegrationDto } from '~/modules/settings/presentation/http/dto/integration.dto';
import { IntegrationsListDto } from '~/modules/settings/presentation/http/dto/integrations-list.dto';
import { SaveIntegrationKeyDto } from '~/modules/settings/presentation/http/dto/save-integration-key.dto';
import { DeleteIntegrationKeySwagger } from '~/modules/settings/presentation/http/swagger/delete-integration-key.swagger';
import { GetIntegrationsSwagger } from '~/modules/settings/presentation/http/swagger/get-integrations.swagger';
import { SaveIntegrationKeySwagger } from '~/modules/settings/presentation/http/swagger/save-integration-key.swagger';

/** «Настройки»: ключи внешних сервисов. Только администратор; сами ключи в ответах не бывают никогда. */
@ApiTags('Settings')
@IsAdmin()
@Controller('settings/integrations')
export class SettingsController implements ISettingsControllerPort {
  constructor(
    private readonly getIntegrationsUseCase: GetIntegrationsUseCase,
    private readonly saveIntegrationKeyUseCase: SaveIntegrationKeyUseCase,
    private readonly deleteIntegrationKeyUseCase: DeleteIntegrationKeyUseCase,
  ) {}

  @Get()
  @GetIntegrationsSwagger()
  @ZodResponse({ status: HttpStatus.OK, type: IntegrationsListDto })
  getIntegrations(): Promise<IntegrationsListType> {
    return this.getIntegrationsUseCase.execute();
  }

  @Put(':name')
  @SaveIntegrationKeySwagger()
  @ZodResponse({ status: HttpStatus.OK, type: IntegrationDto })
  async saveKey(
    @Param() { name }: IntegrationParamDto,
    @Body() { value }: SaveIntegrationKeyDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IntegrationType> {
    const integration = await this.saveIntegrationKeyUseCase.execute(name, value, user);
    setLogComment(response, `${INTEGRATION_TITLES[name]}: задан`);

    return integration;
  }

  @Delete(':name')
  @DeleteIntegrationKeySwagger()
  @ZodResponse({ status: HttpStatus.OK, type: IntegrationDto })
  async deleteKey(
    @Param() { name }: IntegrationParamDto,
    @CurrentUser() user: AuthUserType,
    @Res({ passthrough: true }) response: Response,
  ): Promise<IntegrationType> {
    const integration = await this.deleteIntegrationKeyUseCase.execute(name, user);
    setLogComment(response, `${INTEGRATION_TITLES[name]}: удалён`);

    return integration;
  }
}
