import { normalizeDatabaseUrl } from './database.options';

describe('normalizeDatabaseUrl', () => {
  it('turns sslmode=require into verify-full and keeps the rest', () => {
    expect(
      normalizeDatabaseUrl(
        'postgresql://u:p%40ss@ep-x-pooler.aws.neon.tech/db?sslmode=require&channel_binding=require',
      ),
    ).toBe(
      'postgresql://u:p%40ss@ep-x-pooler.aws.neon.tech/db?sslmode=verify-full&channel_binding=require',
    );
  });

  it('leaves a local URL without TLS alone', () => {
    const url = 'postgresql://u:p@localhost:5432/db';
    expect(normalizeDatabaseUrl(url)).toBe(url);
  });
});
