import { Body, Controller, Get, Post } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { HealthCheckService, TypeOrmHealthIndicator } from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { jest } from '@jest/globals';
import { IsEmail } from 'class-validator';
import request from 'supertest';
import { configureApp } from '../src/app.setup';
import {
  OptionalAuth,
  Public,
  Roles,
} from '../src/common/decorators/auth.decorators';
import { CurrentUser } from '../src/common/decorators/current-user.decorator';
import { HttpModule } from '../src/common/http.module';
import type { RequestUser } from '../src/common/request-user';
import { validateEnv } from '../src/config/env';
import { TokenModule } from '../src/modules/auth/token.module';
import { TokenService } from '../src/modules/auth/token.service';
import { HealthController } from '../src/modules/health/health.controller';

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://unused:unused@localhost:5432/unused',
});

class ProbeDto {
  @IsEmail()
  email: string;
}

@Controller('probe')
class ProbeController {
  @Get('private')
  mine(@CurrentUser() user: RequestUser) {
    return user;
  }

  @OptionalAuth()
  @Get('optional')
  maybe(@CurrentUser() user?: RequestUser) {
    return { signedIn: !!user };
  }

  @Roles('ADMIN')
  @Get('admin')
  admin() {
    return {};
  }

  @Public()
  @Post('validate')
  validate(@Body() body: ProbeDto) {
    return body;
  }
}

/** Exercises the HTTP contract the apps depend on, without a database. */
describe('HTTP contract (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  const customer: RequestUser = { id: 'u1', role: 'CUSTOMER', sessionId: 's1' };
  const get = (path: string) => request(app.getHttpServer()).get(path);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        HttpModule,
        TokenModule,
      ],
      controllers: [HealthController, ProbeController],
      providers: [
        {
          provide: HealthCheckService,
          useValue: {
            check: jest.fn(() => Promise.resolve({ status: 'ok' })),
          },
        },
        { provide: TypeOrmHealthIndicator, useValue: { pingCheck: jest.fn() } },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    token = await app.get(TokenService).signAccessToken(customer);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('serves health outside the API prefix, without a token', async () => {
    await get('/health').expect(200, { status: 'ok' });
    await get('/api/v1/health').expect(404);
  });

  it('requires a Bearer token and returns the payload unwrapped', async () => {
    await get('/api/v1/probe/private').expect(401, {
      code: 'UNAUTHORIZED',
      message: 'Please sign in again.',
    });
    await get('/api/v1/probe/private')
      .auth(token, { type: 'bearer' })
      .expect(200, customer);
  });

  it('reports an expired token separately so the app can refresh', async () => {
    const expired = await new JwtService().signAsync(
      { sub: 'u1', exp: Math.floor(Date.now() / 1000) - 10 },
      { secret: validateEnv(process.env).JWT_SECRET, issuer: 'light-express' },
    );
    const response = await get('/api/v1/probe/optional')
      .auth(expired, { type: 'bearer' })
      .expect(401);
    expect(response.body.code).toBe('TOKEN_EXPIRED');
  });

  it('lets guests use optional-auth routes', async () => {
    await get('/api/v1/probe/optional').expect(200, { signedIn: false });
    await get('/api/v1/probe/optional')
      .auth(token, { type: 'bearer' })
      .expect(200, { signedIn: true });
  });

  it('enforces roles', async () => {
    const response = await get('/api/v1/probe/admin')
      .auth(token, { type: 'bearer' })
      .expect(403);
    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('describes validation failures per field', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/probe/validate')
      .send({ email: 'nope' })
      .expect(422);
    expect(response.body).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'email must be an email',
      details: {
        fields: [{ field: 'email', message: 'email must be an email' }],
      },
    });
  });
});
