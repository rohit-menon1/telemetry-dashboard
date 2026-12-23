import type { NestExpressApplication } from '@nestjs/platform-express';
import { requestLogger } from './common/middleware/request-logger.middleware';

export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.use(requestLogger);
  app.enableShutdownHooks();
  return app;
}
