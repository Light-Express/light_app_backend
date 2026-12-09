import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { Redis } from '../../lib/redis';
import { CacheService } from './cache.service';

describe('CacheService', () => {
  let warn: ReturnType<typeof jest.spyOn>;
  beforeEach(() => {
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('namespaces keys and passes the TTL in seconds', async () => {
    const set = jest.fn(() => Promise.resolve('OK'));
    const get = jest.fn(() => Promise.resolve({ a: 1 }));
    const del = jest.fn(() => Promise.resolve(1));
    const cache = new CacheService(
      { get, set, del } as unknown as Redis,
      'le:test',
    );
    await cache.set('k', { a: 1 }, 60);
    expect(set).toHaveBeenCalledWith('le:test:k', { a: 1 }, { ex: 60 });
    expect(await cache.get('k')).toEqual({ a: 1 });
    expect(get).toHaveBeenCalledWith('le:test:k');
    await cache.delete('k');
    expect(del).toHaveBeenCalledWith('le:test:k');
  });

  it('turns Redis failures into misses and logs them', async () => {
    const failing = () => Promise.reject(new Error('down'));
    const cache = new CacheService(
      { get: failing, set: failing, del: failing } as unknown as Redis,
      'le:test',
    );
    await expect(cache.get('k')).resolves.toBeNull();
    await expect(cache.set('k', 1, 60)).resolves.toBeUndefined();
    await expect(cache.delete('k')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it('does nothing when Redis is not configured', async () => {
    const cache = new CacheService(null, 'le:test');
    expect(cache.enabled).toBe(false);
    await cache.set('k', 1, 60);
    expect(await cache.get('k')).toBeNull();
  });
});
