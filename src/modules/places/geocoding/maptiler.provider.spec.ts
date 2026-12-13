import { jest } from '@jest/globals';
import { featureToPrediction, MapTilerGeocoder } from './maptiler.provider';

const area = {
  name: 'Uyo',
  center: { lat: 5.0377, lng: 7.9128 },
  radiusKm: 15,
};

const reply = (status: number, body: unknown) =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('featureToPrediction', () => {
  it('splits the place name and drops ", Nigeria"', () => {
    expect(
      featureToPrediction(
        {
          id: 'street.123',
          text: 'Abak Road',
          place_name: 'Abak Road, Uyo, Akwa Ibom, Nigeria',
          center: [7.904, 5.023],
        },
        'Uyo',
      ),
    ).toEqual({
      placeId: 'street.123',
      primary: 'Abak Road',
      secondary: 'Uyo, Akwa Ibom',
      address: 'Abak Road, Uyo, Akwa Ibom',
      lat: 5.023,
      lng: 7.904,
    });
  });

  it('falls back to the area name and the address as id', () => {
    expect(
      featureToPrediction(
        { place_name: 'Ibom Plaza, Nigeria', center: [7.91, 5.04] },
        'Uyo',
      ),
    ).toMatchObject({
      placeId: 'Ibom Plaza',
      primary: 'Ibom Plaza',
      secondary: 'Uyo',
    });
  });

  it('skips features without a name or a position', () => {
    expect(featureToPrediction({ place_name: 'Uyo' }, 'Uyo')).toBeNull();
    expect(featureToPrediction({ center: [7.9, 5] }, 'Uyo')).toBeNull();
  });
});

describe('MapTilerGeocoder', () => {
  const geocoder = new MapTilerGeocoder('secret-key');
  afterEach(() => jest.restoreAllMocks());

  it('searches around the service area and drops far results', async () => {
    const fetch = reply(200, {
      features: [
        {
          text: 'Ibom Plaza',
          place_name: 'Ibom Plaza, Uyo, Nigeria',
          center: [7.9128, 5.0377],
        },
        {
          text: 'Calabar',
          place_name: 'Calabar, Nigeria',
          center: [8.3417, 4.9757],
        },
      ],
    });

    const predictions = await geocoder.search('ibom plaza', {
      country: 'ng',
      area,
    });

    expect(predictions.map((p) => p.primary)).toEqual(['Ibom Plaza']);
    const url = fetch.mock.calls[0][0] as URL;
    expect(url.pathname).toBe('/geocoding/ibom%20plaza.json');
    expect(url.searchParams.get('key')).toBe('secret-key');
    expect(url.searchParams.get('country')).toBe('ng');
    expect(url.searchParams.get('limit')).toBe('8');
    expect(url.searchParams.get('proximity')).toBe('7.9128,5.0377');
    expect(url.searchParams.get('bbox')?.split(',')).toHaveLength(4);
  });

  it('reverse geocodes to the first place name', async () => {
    const fetch = reply(200, {
      features: [{ place_name: 'Oron Road, Uyo, Nigeria' }],
    });
    expect(await geocoder.reverse({ lat: 5.0425, lng: 7.9305 })).toBe(
      'Oron Road, Uyo',
    );
    expect((fetch.mock.calls[0][0] as URL).pathname).toBe(
      '/geocoding/7.9305,5.0425.json',
    );
  });

  it('answers null when nothing is at the point', async () => {
    reply(200, { features: [] });
    expect(await geocoder.reverse({ lat: 0, lng: 0 })).toBeNull();
  });

  it('throws on a failed response without revealing the key', async () => {
    reply(503, {});
    const failure = geocoder.search('ibom', { country: 'ng', area });
    await expect(failure).rejects.toThrow('HTTP 503');
    await expect(failure).rejects.not.toThrow(/secret-key/);
  });
});
