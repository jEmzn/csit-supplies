import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { API_PREFIX, configureApp } from './app.setup';
import { appConfig } from './config/app.config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);
  app.enableShutdownHooks();
  const { port, corsOrigins } = appConfig();
  await app.listen(port);
  Logger.log(
    `API ready at http://localhost:${port}/${API_PREFIX} (CORS: ${corsOrigins.join(', ')})`,
    'Bootstrap',
  );
}
void bootstrap();
