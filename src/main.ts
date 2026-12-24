import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from './app.setup';
import { setupSwagger } from './common/swagger/swagger';
import { type Env, swaggerEnabled } from './config/env';

async function bootstrap(): Promise<void> {
  // Must run before any module that uses @Transactional() is imported.
  initializeTransactionalContext();
  const { AppModule } = await import('./app.module.js');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    // Paystack signs the exact bytes it sends; the webhook needs them.
    rawBody: true,
  });
  app.useLogger(app.get(Logger));
  configureApp(app);
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  if (config.get('DEV_EXPOSE_OTP', { infer: true })) {
    app
      .get(Logger)
      .warn(
        'DEV_EXPOSE_OTP is on: OTP codes are returned in the X-Dev-Otp header. Insecure; turn it off before launch.',
      );
  }
  if (
    swaggerEnabled({
      NODE_ENV: config.get('NODE_ENV', { infer: true }),
      SWAGGER_ENABLED: config.get('SWAGGER_ENABLED', { infer: true }),
    })
  ) {
    setupSwagger(app);
  }
  await app.listen(config.get('PORT', { infer: true }));
}

void bootstrap();
