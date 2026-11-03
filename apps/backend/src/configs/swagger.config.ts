import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { REFRESH_COOKIE_NAME } from '~/core/auth/presentation/http/constants/refresh-cookie';

export const setupSwagger = (app: INestApplication, prefix: string) => {
  const config = new DocumentBuilder()
    .setTitle('AI Photo Studio API')
    .setVersion('0.1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' })
    .addCookieAuth(REFRESH_COOKIE_NAME)
    .build();

  const document = SwaggerModule.createDocument(app, config);

  SwaggerModule.setup(`${prefix}/docs`, app, cleanupOpenApiDoc(document));
};
