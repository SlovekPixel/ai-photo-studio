import { Module } from '@nestjs/common';
import { SecretsModule } from '~/core/secrets/secrets.module';
import { GenerationsModule } from '~/modules/generations/generations.module';
import { DeleteIntegrationKeyUseCase } from '~/modules/settings/application/use-cases/delete-integration-key.use-case';
import { GetIntegrationsUseCase } from '~/modules/settings/application/use-cases/get-integrations.use-case';
import { SaveIntegrationKeyUseCase } from '~/modules/settings/application/use-cases/save-integration-key.use-case';
import { SettingsController } from '~/modules/settings/presentation/http/settings.controller';
import { YandexDiskModule } from '~/modules/yandex-disk/yandex-disk.module';

/**
 * «Настройки» администратора: ключ ComfyUI и токен Яндекс Диска. Хранит их core/secrets — зашифрованными,
 * проверяют перед сохранением сами модули сервисов: generations и yandex-disk.
 */
@Module({
  imports: [SecretsModule, GenerationsModule, YandexDiskModule],
  controllers: [SettingsController],
  providers: [GetIntegrationsUseCase, SaveIntegrationKeyUseCase, DeleteIntegrationKeyUseCase],
})
export class SettingsModule {}
