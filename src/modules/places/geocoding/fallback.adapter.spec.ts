import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { FallbackGeocoder } from './fallback.adapter';
import type { GeocodingProvider } from './geocoding.port';
import type { PlacePrediction } from '../places.types';

const area = {
  name: 'Uyo',
  center: { lat: 5.0377, lng: 7.9128 },
  radiusKm: 15,
};
const options = { country: 'ng', area };
const place = (primary: string): PlacePrediction => ({
  placeId: primary,
  primary,
  secondary: 'Uyo',
  address: `${primary}, Uyo`,
  lat: 5.04,
  lng: 7.92,
});

const provider = (found: PlacePrediction[], address: string | null = null) => ({
  search: jest.fn(() => Promise.resolve(found)),
  reverse: jest.fn(() => Promise.resolve(address)),
});

beforeEach(() =>
  jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined),
);
afterEach(() => jest.restoreAllMocks());

const build = (
  a: ReturnType<typeof provider>,
  b: ReturnType<typeof provider>,
) =>
  new FallbackGeocoder(
    a as unknown as GeocodingProvider,
    b as unknown as GeocodingProvider,
  );

describe('FallbackGeocoder', () => {
  it('uses the first provider when it has results', async () => {
    const a = provider([place('A')]);
    const b = provider([place('B')]);
    expect(await build(a, b).search('x', options)).toEqual([place('A')]);
    expect(b.search).not.toHaveBeenCalled();
  });

  it('asks the second provider when the first finds nothing or fails', async () => {
    const b = provider([place('B')]);
    expect(await build(provider([]), b).search('x', options)).toEqual([
      place('B'),
    ]);
    const failing = provider([]);
    failing.search.mockRejectedValue(new Error('down'));
    expect(await build(failing, b).search('x', options)).toEqual([place('B')]);
  });

  it('gives nothing when both have nothing, and reverse falls back too', async () => {
    expect(
      await build(provider([]), provider([])).search('x', options),
    ).toEqual([]);
    expect(
      await build(provider([], null), provider([], 'Oron Road, Uyo')).reverse({
        lat: 5,
        lng: 7.9,
      }),
    ).toBe('Oron Road, Uyo');
  });
});
