import { validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/light_express',
};

describe('validateEnv', () => {
  it('applies defaults', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(3000);
    expect(env.JWT_ACCESS_TTL).toBe('15m');
    expect(env.DATABASE_DIRECT_URL).toBe('');
    expect(env.CORS_ORIGINS).toEqual([]);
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
      /DATABASE_URL[\s\S]*JWT_SECRET[\s\S]*SMTP_HOST/,
    );
  });
});
