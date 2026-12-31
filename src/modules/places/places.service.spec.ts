import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { CacheService } from '../../common/cache/cache.service';
import type { AppSettingsService } from '../app-config/app-settings.service';
import type { GeocodingProvider } from './geocoding/geocoding.port';
import type { LandmarksService } from './landmarks/landmarks.service';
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

const uniuyo: PlacePrediction = {
  placeId: 'landmark:1',
  primary: 'University of Uyo (Town Campus)',
  secondary: 'Uyo',
  address: 'University of Uyo, Town Campus, Uyo',
  lat: 5.0409,
  lng: 7.9244,
};

const setup = () => {
  const geocoder = {
    search: jest.fn(() => Promise.resolve([plaza])),
    reverse: jest.fn(() => Promise.resolve<string | null>('Oron Road, Uyo')),
  };
  const settings = {
    get: () => Promise.resolve(area),
  } as unknown as AppSettingsService;
  const landmarks = {
    search: jest.fn(() => Promise.resolve<PlacePrediction[]>([])),
    addressAt: jest.fn(() => Promise.resolve<string | null>(null)),
    list: jest.fn(() => Promise.resolve<PlacePrediction[]>([])),
  };
  const service = new PlacesService(
    geocoder as unknown as GeocodingProvider,
    settings,
    memoryCache(),
    landmarks as unknown as LandmarksService,
  );
  return { geocoder, landmarks, service };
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

  it('puts our landmarks first and drops a map result at the same spot', async () => {
    const { geocoder, landmarks, service } = setup();
    landmarks.search.mockResolvedValue([uniuyo]);
    geocoder.search.mockResolvedValue([
      { ...plaza, lat: 5.04092, lng: 7.92441 }, // same place, a few metres away
      plaza,
    ]);
    expect(await service.autocomplete('uniuyo', 'ng')).toEqual([uniuyo, plaza]);
  });

  it('still answers from landmarks when the map provider is down', async () => {
    const { geocoder, landmarks, service } = setup();
    landmarks.search.mockResolvedValue([uniuyo]);
    geocoder.search.mockRejectedValue(new Error('down'));
    expect(await service.autocomplete('uniuyo', 'ng')).toEqual([uniuyo]);
  });

  it('answers from the map provider when the landmark lookup fails', async () => {
    const { landmarks, service } = setup();
    landmarks.search.mockRejectedValue(new Error('db'));
    expect(await service.autocomplete('ibom', 'ng')).toEqual([plaza]);
  });

  it('names a pin at a landmark after it, without asking the map provider', async () => {
    const { geocoder, landmarks, service } = setup();
    landmarks.addressAt.mockResolvedValue(uniuyo.address);
    expect(await service.reverse({ lat: 5.0409, lng: 7.9244 })).toEqual({
      address: uniuyo.address,
      lat: 5.0409,
      lng: 7.9244,
    });
    expect(geocoder.reverse).not.toHaveBeenCalled();
  });

  it('lists the curated landmarks, and an empty list when that fails', async () => {
    const { landmarks, service } = setup();
    landmarks.list.mockResolvedValueOnce([uniuyo]);
    expect(await service.listLandmarks()).toEqual([uniuyo]);
    landmarks.list.mockRejectedValueOnce(new Error('db'));
    expect(await service.listLandmarks()).toEqual([]);
  });
});
