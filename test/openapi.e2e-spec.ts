import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';
import { setupSwagger } from '../src/common/swagger/swagger';
import { migrateTestDatabase } from './support/database';

interface Schema {
  type?: string;
  $ref?: string;
  enum?: unknown[];
  allOf?: unknown[];
  oneOf?: unknown[];
  properties?: Record<string, Schema>;
}
interface Operation {
  summary?: string;
  security?: Record<string, string[]>[];
  responses: Record<string, unknown>;
}
interface Document {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
  security: Record<string, string[]>[];
}

/** The generated OpenAPI document must stay accurate enough to drive Swagger UI correctly. */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

suite('OpenAPI document (e2e)', () => {
  let app: NestExpressApplication;
  let doc: Document;
  const operations = () =>
    Object.entries(doc.paths).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, op]) => ({
        route: `${method.toUpperCase()} ${path}`,
        op,
      })),
    );

  beforeAll(async () => {
    await migrateTestDatabase(testUrl!);
    initializeTransactionalContext();
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    setupSwagger(app);
    await app.init();
    doc = (await request(app.getHttpServer()).get('/docs/openapi.json'))
      .body as Document;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('serves Swagger UI and the JSON document', async () => {
    const page = await request(app.getHttpServer()).get('/docs').expect(200);
    expect(page.text).toContain('swagger-ui-bundle.js');
    expect(doc.paths['/api/v1/auth/login']).toBeDefined();
  });

  /**
   * An untyped property is shown by Swagger UI as a string, so a number or boolean would be
   * sent as "5" / "true" and rejected by validation. Every property must declare its type.
   */
  it('gives every schema property an explicit type', () => {
    const untyped = Object.entries(doc.components.schemas).flatMap(
      ([name, schema]) =>
        Object.entries(schema.properties ?? {})
          .filter(
            ([, p]) => !p.type && !p.$ref && !p.enum && !p.allOf && !p.oneOf,
          )
          .map(([property]) => `${name}.${property}`),
    );
    expect(untyped).toEqual([]);
    expect(doc.components.schemas.LatLngDto.properties?.lat.type).toBe(
      'number',
    );
  });

  it('documents every operation with a summary and a success response', () => {
    const missing = operations()
      .filter(
        ({ op, route }) =>
          !route.startsWith('GET /health') &&
          (!op.summary ||
            !Object.keys(op.responses).some((code) => code.startsWith('2'))),
      )
      .map(({ route }) => route);
    expect(missing).toEqual([]);
  });

  it('marks public, optional and protected routes like the auth guard does', () => {
    expect(doc.security).toEqual([{ bearer: [] }]);
    const security = (route: string) =>
      operations().find((o) => o.route === route)?.op.security;
    expect(security('POST /api/v1/auth/login')).toEqual([{}]);
    expect(security('GET /api/v1/app/config')).toEqual([{}]);
    expect(security('POST /api/v1/auth/verify-email')).toEqual([
      {},
      { bearer: [] },
    ]);
    // Protected routes inherit the document-wide bearer requirement.
    expect(security('GET /api/v1/me')).toBeUndefined();
  });
});
