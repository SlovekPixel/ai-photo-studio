import { Module } from '@nestjs/common';
import { AuthModule } from '~/core/auth/auth.module';
import { StorageModule } from '~/core/storage/storage.module';
import { SystemSettingsController } from '~/modules/settings/presentation/http/system-settings.controller';
import { SecretsModule } from '~/core/secrets/secrets.module';
import { GenerationsModule } from '~/modules/generations/generations.module';
import { DeleteIntegrationKeyUseCase } from '~/modules/settings/application/use-cases/delete-integration-key.use-case';
import { GetIntegrationsUseCase } from '~/modules/settings/application/use-cases/get-integrations.use-case';
import { SaveIntegrationKeyUseCase } from '~/modules/settings/application/use-cases/save-integration-key.use-case';
import { SettingsController } from '~/modules/settings/presentation/http/settings.controller';
import { YandexDiskModule } from '~/modules/yandex-disk/yandex-disk.module';

/** Управление паролем администратора, хранилищем и ключами внешних сервисов. */
@Module({
  imports: [AuthModule, StorageModule, SecretsModule, GenerationsModule, YandexDiskModule],
  controllers: [SettingsController, SystemSettingsController],
  providers: [GetIntegrationsUseCase, SaveIntegrationKeyUseCase, DeleteIntegrationKeyUseCase],
})
export class SettingsModule {}
