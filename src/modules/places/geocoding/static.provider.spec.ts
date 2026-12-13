import { StaticGeocoder } from './static.provider';

describe('StaticGeocoder', () => {
  const geocoder = new StaticGeocoder();

  it('searches names and areas, case-insensitively, up to 8 results', async () => {
    const [plaza] = await geocoder.search('IBOM PLAZA');
    expect(plaza).toEqual({
      placeId: 'p_ibom_plaza',
      primary: 'Ibom Plaza',
      secondary: 'Uyo',
      address: 'Ibom Plaza, Uyo',
      lat: 5.0377,
      lng: 7.9128,
    });
    expect(await geocoder.search('uyo')).toHaveLength(8);
    expect(await geocoder.search('nowhere')).toEqual([]);
  });

  it('keeps places outside the service area, so the app can say it does not deliver there', async () => {
    expect((await geocoder.search('calabar'))[0]?.primary).toBe('Calabar');
  });

  it('describes a point by the nearest known place', async () => {
    expect(await geocoder.reverse({ lat: 5.0378, lng: 7.9129 })).toBe(
      'Ibom Plaza, Uyo',
    );
    expect(await geocoder.reverse({ lat: 5.06, lng: 7.96 })).toMatch(/^Near /);
    expect(await geocoder.reverse({ lat: 6.5, lng: 3.4 })).toBeNull();
  });
});
