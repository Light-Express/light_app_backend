import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { CacheService } from '../../common/cache/cache.service';
import type { AppSettingsService } from '../app-config/app-settings.service';
import type { GeocodingProvider } from './geocoding/geocoding.provider';
import { PlacesService } from './places.service';
import type { PlacePrediction } from './places.types';

const area = {
  name: 'Uyo',
  center: { lat: 5.0377, lng: 7.9128 },
  radiusKm: 15,
};
const plaza: PlacePrediction = {
  placeId: 'p_ibom_plaza',
  primary: 'Ibom Plaza',
  secondary: 'Uyo',
  address: 'Ibom Plaza, Uyo',
  lat: 5.0377,
  lng: 7.9128,
};

/** A cache that really stores, so hits and misses can be observed. */
const memoryCache = () => {
  const store = new Map<string, unknown>();
  return {
    get: (key: string) => Promise.resolve(store.get(key) ?? null),
    set: (key: string, value: unknown) => {
      store.set(key, value);
      return Promise.resolve();
    },
  } as unknown as CacheService;
};

const setup = () => {
  const geocoder = {
    search: jest.fn(() => Promise.resolve([plaza])),
    reverse: jest.fn(() => Promise.resolve<string | null>('Oron Road, Uyo')),
  };
  const settings = {
    get: () => Promise.resolve(area),
  } as unknown as AppSettingsService;
  const service = new PlacesService(
    geocoder as unknown as GeocodingProvider,
    settings,
    memoryCache(),
  );
  return { geocoder, service };
};

describe('PlacesService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('answers short queries with nothing, without calling the provider', async () => {
    const { geocoder, service } = setup();
    expect(await service.autocomplete(' i ', 'ng')).toEqual([]);
    expect(geocoder.search).not.toHaveBeenCalled();
  });

  it('searches the service area and caches identical queries', async () => {
    const { geocoder, service } = setup();
    expect(await service.autocomplete('Ibom  Plaza', 'ng')).toEqual([plaza]);
    expect(await service.autocomplete('ibom plaza ', 'ng')).toEqual([plaza]);
    expect(geocoder.search).toHaveBeenCalledTimes(1);
    expect(geocoder.search).toHaveBeenCalledWith('Ibom Plaza', {
      country: 'ng',
      area,
    });
  });

  it('turns a provider failure into no results, and does not cache it', async () => {
    const { geocoder, service } = setup();
    geocoder.search.mockRejectedValueOnce(new Error('timeout'));
    expect(await service.autocomplete('ibom', 'ng')).toEqual([]);
    expect(await service.autocomplete('ibom', 'ng')).toEqual([plaza]);
  });

  it('reverse geocodes, keeping the coordinates sent', async () => {
    const { service } = setup();
    expect(await service.reverse({ lat: 5.0425, lng: 7.9305 })).toEqual({
      address: 'Oron Road, Uyo',
      lat: 5.0425,
      lng: 7.9305,
    });
  });

  it('falls back to a pinned location when no address is known or the provider fails', async () => {
    const { geocoder, service } = setup();
    geocoder.reverse.mockResolvedValueOnce(null);
    expect((await service.reverse({ lat: 5.0377, lng: 7.9 })).address).toBe(
      'Pinned location (5.0377, 7.9000)',
    );
    geocoder.reverse.mockRejectedValueOnce(new Error('down'));
    expect((await service.reverse({ lat: 1, lng: 2 })).address).toBe(
      'Pinned location (1.0000, 2.0000)',
    );
  });
});
