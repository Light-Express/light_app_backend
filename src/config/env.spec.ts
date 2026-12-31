import { swaggerEnabled, validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/light_express',
  REDIS_URL: 'redis://localhost:6379',
};

describe('validateEnv', () => {
  it('applies defaults', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(3000);
    expect(env.JWT_ACCESS_TTL).toBe('15m');
    expect(env.DATABASE_DIRECT_URL).toBe('');
    expect(env.CORS_ORIGINS).toEqual([]);
    expect(env.JOBS_ENABLED).toBe(true);
    expect(env.SAVE_CARDS_ENABLED).toBe(false);
  });

  it('switches saved cards on only with "true"', () => {
    expect(
      validateEnv({ ...base, SAVE_CARDS_ENABLED: 'true' }).SAVE_CARDS_ENABLED,
    ).toBe(true);
    expect(() => validateEnv({ ...base, SAVE_CARDS_ENABLED: 'yes' })).toThrow(
      /SAVE_CARDS_ENABLED/,
    );
  });

  it('turns background jobs off only with "false"', () => {
    expect(validateEnv({ ...base, JOBS_ENABLED: 'false' }).JOBS_ENABLED).toBe(
      false,
    );
    expect(() => validateEnv({ ...base, JOBS_ENABLED: 'no' })).toThrow(
      /JOBS_ENABLED/,
    );
  });

  it('requires a redis:// or rediss:// REDIS_URL for the queues', () => {
    expect(() => validateEnv({ DATABASE_URL: base.DATABASE_URL })).toThrow(
      /REDIS_URL/,
    );
    expect(() =>
      validateEnv({ ...base, REDIS_URL: 'https://example.upstash.io' }),
    ).toThrow(/REDIS_URL/);
    expect(
      validateEnv({ ...base, REDIS_URL: 'rediss://default:t@host:6379' })
        .REDIS_URL,
    ).toBe('rediss://default:t@host:6379');
  });

  it('parses lists and numbers from strings', () => {
    const env = validateEnv({
      ...base,
      DB_POOL_SIZE: '5',
      CORS_ORIGINS: 'https://a.ng, https://b.ng',
    });
    expect(env.DB_POOL_SIZE).toBe(5);
    expect(env.CORS_ORIGINS).toEqual(['https://a.ng', 'https://b.ng']);
  });

  it('requires a PostgreSQL connection string', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL/);
    expect(() => validateEnv({ DATABASE_URL: 'localhost' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('refuses unsafe production settings', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL[\s\S]*JWT_SECRET[\s\S]*DATA_ENCRYPTION_KEY[\s\S]*ZEPTO_API_KEY[\s\S]*UPSTASH_REDIS_REST_URL[\s\S]*MAPTILER_API_KEY[\s\S]*PAYSTACK_SECRET_KEY/,
    );
  });

  it('serves API docs by default except in production', () => {
    expect(swaggerEnabled(validateEnv(base))).toBe(true);
    expect(swaggerEnabled(validateEnv({ ...base, SWAGGER_ENABLED: '' }))).toBe(
      true,
    );
    expect(
      swaggerEnabled({ NODE_ENV: 'production', SWAGGER_ENABLED: undefined }),
    ).toBe(false);
    expect(
      swaggerEnabled(validateEnv({ ...base, SWAGGER_ENABLED: 'false' })),
    ).toBe(false);
    expect(
      swaggerEnabled({ NODE_ENV: 'production', SWAGGER_ENABLED: true }),
    ).toBe(true);
  });
});
