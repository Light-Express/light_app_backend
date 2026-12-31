import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { CacheService } from '../../common/cache/cache.service';
import type { Redis } from '../../lib/redis';
import { DEFAULT_APP_SETTINGS } from './app-config.types';
import {
  AppSettingsService,
  SETTINGS_CACHE_TTL_SECONDS,
} from './app-settings.service';
import type { AppSetting } from './entities/app-setting.entity';

/** Just enough of the Upstash client, backed by a Map. */
const fakeRedis = () => {
  const store = new Map<string, unknown>();
  return {
    store,
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: unknown, _options?: unknown) => {
      store.set(key, structuredClone(value));
      return Promise.resolve('OK');
    }),
    del: jest.fn((key: string) => Promise.resolve(store.delete(key) ? 1 : 0)),
  };
};

const build = (rows: Partial<AppSetting>[], redis = fakeRedis()) => {
  const find = jest.fn(() => Promise.resolve(rows));
  const service = new AppSettingsService(
    { find } as unknown as Repository<AppSetting>,
    new CacheService(redis as unknown as Redis, 'le:test'),
  );
  return { find, redis, service };
};

describe('AppSettingsService', () => {
  it('returns the launch defaults when nothing is stored', async () => {
    const { service } = build([]);
    expect(await service.get('serviceArea')).toEqual({
      name: 'Uyo',
      center: { lat: 5.0377, lng: 7.9128 },
      radiusKm: 15,
    });
    expect(await service.get('operatingHours')).toEqual({
      start: '07:00',
      end: '21:00',
    });
  });

  it('prefers stored values and ignores unknown keys', async () => {
    const { service } = build([
      { key: 'minAppVersion', value: '1.2.0' },
      { key: 'somethingElse', value: 42 },
    ]);
    const config = await service.appConfig();
    expect(config.minAppVersion).toBe('1.2.0');
    expect(config).not.toHaveProperty('somethingElse');
  });

  it('builds the full app config, banner included when enabled', async () => {
    const { service } = build([]);
    const defaults = DEFAULT_APP_SETTINGS;
    expect(await service.appConfig()).toEqual({
      minAppVersion: defaults.minAppVersion,
      storeUrl: defaults.storeUrl,
      featureFlags: defaults.featureFlags,
      serviceArea: defaults.serviceArea,
      operatingHours: defaults.operatingHours,
      support: defaults.support,
      promoBanner: defaults.promoBanner,
    });
  });

  it('never sends the dispatch settings to the app', async () => {
    const { service } = build([]);
    expect(await service.appConfig()).not.toHaveProperty('dispatch');
  });

  it('leaves the banner out when its flag is off or it is null', async () => {
    const flagsOff = build([
      {
        key: 'featureFlags',
        value: { ...DEFAULT_APP_SETTINGS.featureFlags, promoBanner: false },
      },
    ]);
    expect(await flagsOff.service.appConfig()).not.toHaveProperty(
      'promoBanner',
    );
    const nullBanner = build([{ key: 'promoBanner', value: null }]);
    expect(await nullBanner.service.appConfig()).not.toHaveProperty(
      'promoBanner',
    );
  });

  it('caches in Redis for 60 seconds and shares concurrent lookups', async () => {
    const { service, find, redis } = build([]);
    await Promise.all([service.get('storeUrl'), service.get('support')]);
    expect(find).toHaveBeenCalledTimes(1);
    expect(redis.get).toHaveBeenCalledTimes(1);
    expect(redis.set).toHaveBeenCalledWith(
      'le:test:app-settings',
      DEFAULT_APP_SETTINGS,
      { ex: SETTINGS_CACHE_TTL_SECONDS },
    );

    await service.get('storeUrl');
    expect(find).toHaveBeenCalledTimes(1);

    await service.invalidate();
    await service.get('storeUrl');
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('serves values another instance cached, without the database', async () => {
    const redis = fakeRedis();
    redis.store.set('le:test:app-settings', {
      ...DEFAULT_APP_SETTINGS,
      minAppVersion: '9.9.9',
    });
    const { service, find } = build([], redis);
    expect(await service.get('minAppVersion')).toBe('9.9.9');
    expect(find).not.toHaveBeenCalled();
  });

  it('falls back to the database when Redis fails', async () => {
    const redis = fakeRedis();
    redis.get.mockRejectedValue(new Error('timeout'));
    redis.set.mockRejectedValue(new Error('timeout'));
    const { service, find } = build(
      [{ key: 'minAppVersion', value: '1.3.0' }],
      redis,
    );
    expect(await service.get('minAppVersion')).toBe('1.3.0');
    expect(find).toHaveBeenCalledTimes(1);
  });
});
