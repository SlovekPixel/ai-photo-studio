import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from '~/app.module';
import { API_PREFIX, configureApp } from '~/configs/app.config';
import { setupSwagger } from '~/configs/swagger.config';
import { configureZod } from '~/configs/zod.config';
import {
  VALIDATED_CONFIG_PORT,
  type IValidatedConfigPort,
} from '~/core/config/application/ports/validated-config.port';

async function bootstrap(): Promise<NestExpressApplication> {
  configureZod();

  // логи старта копятся, пока в configureApp не подключится логгер приложения
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get<IValidatedConfigPort>(VALIDATED_CONFIG_PORT);

  configureApp(app);

  if (import.meta.env.DEV || config.get('ENABLE_SWAGGER')) setupSwagger(app, API_PREFIX);

  // В dev приложение поднимает vite-plugin-node внутри dev-сервера Vite, listen не нужен
  if (import.meta.env.PROD) {
    app.enableShutdownHooks();
    await app.listen(config.get('BACKEND_PORT'), config.get('BACKEND_HOST'));
  }

  return app;
}

export const viteNodeApp = bootstrap();
