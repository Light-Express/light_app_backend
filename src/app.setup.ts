import { RequestMethod, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { devOtpMiddleware } from './common/dev-otp';
import type { Env } from './config/env';
import { ErrorCode } from './common/errors/error-codes';

/** HTTP behaviour shared by `main.ts` and the e2e tests. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const origins = config.get('CORS_ORIGINS', { infer: true });
  const production = config.get('NODE_ENV', { infer: true }) === 'production';

  app.set('trust proxy', config.get('TRUST_PROXY', { infer: true }));
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // Over plain http (e.g. http://<LAN IP>:3000/docs in development) this would make the
          // browser fetch Swagger UI's assets over https, and they would fail to load.
          upgradeInsecureRequests: production ? [] : null,
        },
      },
    }),
  );
  if (config.get('DEV_EXPOSE_OTP', { infer: true })) app.use(devOtpMiddleware);
  app.use(compression());
  app.enableCors({
    origin: production ? origins : true,
  });
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: config.get('RATE_LIMIT_MAX', { infer: true }),
      // Paystack retries webhooks; they are authenticated by signature instead.
      skip: (req) => req.path === '/api/v1/webhooks/paystack',
      message: {
        code: ErrorCode.RATE_LIMITED,
        message: 'Too many requests. Please try again shortly.',
      },
    }),
  );
  app.setGlobalPrefix('api', {
    exclude: [{ path: 'health', method: RequestMethod.GET }],
  });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableShutdownHooks();
}
