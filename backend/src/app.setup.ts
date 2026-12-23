import type { NestExpressApplication } from '@nestjs/platform-express';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { jsonBody, requireJsonContentType } from './common/middleware/json-body.middleware';
import { requestLogger } from './common/middleware/request-logger.middleware';

export function configureApp(app: NestExpressApplication): NestExpressApplication {
  app.use(requestLogger);
  app.use(requireJsonContentType);
  app.use(jsonBody);
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();
  return app;
}
