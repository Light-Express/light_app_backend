import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  type OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';
import { ApiErrorDto } from './api-error';

export const SWAGGER_PATH = 'docs';
export const BEARER_AUTH = 'bearer';

/** Builds the OpenAPI document from the controllers and DTOs. */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Light Express API')
    .setDescription(
      [
        'Shared API for the Light Express customer app, Light Rider and Light Admin.',
        '',
        '- Success returns the payload itself (camelCase, no envelope).',
        '- Errors return `{ code, message, details? }`; validation errors are `422 VALIDATION_ERROR` with `details.fields[]`.',
        '- Routes need a Bearer access token unless marked otherwise. Use **Authorize** with the `accessToken` from login.',
        '- Money is whole naira. Times are ISO 8601 UTC.',
      ].join('\n'),
    )
    .setVersion('1')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      BEARER_AUTH,
    )
    // Protected by default, like the guard. Public routes override this (see `@Public()`).
    .addSecurityRequirements(BEARER_AUTH)
    .build();

  return SwaggerModule.createDocument(app, config, {
    extraModels: [ApiErrorDto],
    operationIdFactory: (controllerKey, methodKey) =>
      `${controllerKey.replace(/Controller$/, '')}_${methodKey}`,
  });
}

/** Serves Swagger UI at /docs and the document at /docs/openapi.json. */
export function setupSwagger(app: INestApplication): void {
  SwaggerModule.setup(SWAGGER_PATH, app, () => createOpenApiDocument(app), {
    jsonDocumentUrl: `${SWAGGER_PATH}/openapi.json`,
    raw: ['json'],
    customSiteTitle: 'Light Express API',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      tryItOutEnabled: true,
    },
  });
}
