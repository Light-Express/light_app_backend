import { jest } from '@jest/globals';
import { PhotonGeocoder, photonToPrediction } from './photon.adapter';

const area = {
  name: 'Uyo',
  center: { lat: 5.0377, lng: 7.9128 },
  radiusKm: 15,
};

const reply = (body: unknown, status = 200) =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));

const feature = (
  name: string,
  lng: number,
  lat: number,
  countrycode = 'NG',
) => ({
  geometry: { coordinates: [lng, lat] as [number, number] },
  properties: {
    osm_type: 'W',
    osm_id: 1,
    name,
    street: 'Ikpa Road',
    city: 'Uyo',
    countrycode,
  },
});

afterEach(() => jest.restoreAllMocks());

describe('photonToPrediction', () => {
  it('reads GeoJSON [lng, lat] the right way round', () => {
    expect(
      photonToPrediction(feature('University of Uyo', 7.92, 5.04), 'Uyo'),
    ).toEqual({
      placeId: 'photon:W1',
      primary: 'University of Uyo',
      secondary: 'Ikpa Road, Uyo',
      address: 'University of Uyo, Ikpa Road, Uyo',
      lat: 5.04,
      lng: 7.92,
    });
  });

  it('skips features without a name or a position', () => {
    expect(
      photonToPrediction({ properties: { city: 'Uyo' } }, 'Uyo'),
    ).toBeNull();
    expect(photonToPrediction({ properties: { name: 'X' } }, 'Uyo')).toBeNull();
  });
});

describe('PhotonGeocoder', () => {
  it('keeps Nigerian results inside the service area, in the area bias', async () => {
    const fetchMock = reply({
      features: [
        feature('University of Uyo', 7.92, 5.04),
        feature('Penang Market', 100.27, 5.4), // far away
        feature('Lagos Plaza', 7.92, 5.04, 'GH'), // wrong country
      ],
    });
    const results = await new PhotonGeocoder('https://photon.example').search(
      'uni',
      {
        country: 'ng',
        area,
      },
    );
    expect(results.map((r) => r.primary)).toEqual(['University of Uyo']);
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get('lat')).toBe('5.0377');
    expect(url.searchParams.get('lon')).toBe('7.9128');
  });

  it('turns an HTTP error into a thrown error', async () => {
    reply({}, 503);
    await expect(
      new PhotonGeocoder('https://photon.example').search('uni', {
        country: 'ng',
        area,
      }),
    ).rejects.toThrow('HTTP 503');
  });

  it('reverse geocodes to an address', async () => {
    reply({ features: [feature('Udoedok Street', 7.92, 5.03)] });
    expect(
      await new PhotonGeocoder('https://photon.example').reverse({
        lat: 5.03,
        lng: 7.92,
      }),
    ).toBe('Udoedok Street, Ikpa Road, Uyo');
  });
});
