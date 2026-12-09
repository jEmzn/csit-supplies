import type { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';
import { appConfig } from './config/app.config';

export const API_PREFIX = 'api/v1';
/** server/static (same path from src/ under ts-node and from dist/ after build). */
export const STATIC_DIR = join(__dirname, '..', 'static');

/** Shared by main.ts and the e2e tests so both run the exact same HTTP pipeline. */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.disable('x-powered-by');
  app.setGlobalPrefix(API_PREFIX);
  app.enableCors({
    origin: appConfig().corsOrigins,
    exposedHeaders: ['Content-Disposition', 'X-Document-Revision'],
  });
  // Material images: /static/materials/* (outside the /api/v1 prefix)
  app.useStaticAssets(STATIC_DIR, { prefix: '/static/', index: false, fallthrough: true });
  app.useGlobalFilters(new AllExceptionsFilter());
  return app;
}
