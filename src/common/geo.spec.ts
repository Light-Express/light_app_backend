import {
  estimatedDrivingKm,
  haversineKm,
  isInServiceArea,
  rideMinutes,
  serviceAreaBounds,
} from './geo';

const ibomPlaza = { lat: 5.0377, lng: 7.9128 };
const ewet = { lat: 5.0291, lng: 7.9302 };
const calabar = { lat: 4.9757, lng: 8.3417 };
const uyo = { center: ibomPlaza, radiusKm: 15 };

describe('geo', () => {
  it('measures straight-line distance in km', () => {
    expect(haversineKm(ibomPlaza, ibomPlaza)).toBe(0);
    expect(haversineKm(ibomPlaza, ewet)).toBeCloseTo(2.15, 2);
    expect(haversineKm(ibomPlaza, ewet)).toBeCloseTo(
      haversineKm(ewet, ibomPlaza),
      10,
    );
  });

  it('estimates driving distance like the app (× 1.3, one decimal)', () => {
    expect(estimatedDrivingKm(ibomPlaza, ewet)).toBeCloseTo(2.8, 10);
  });

  it('turns km into whole riding minutes at 25 km/h', () => {
    expect(rideMinutes(2.8)).toBe(7);
    expect(rideMinutes(0)).toBe(0);
  });

  it('checks the service area', () => {
    expect(isInServiceArea(ewet, uyo)).toBe(true);
    expect(isInServiceArea(calabar, uyo)).toBe(false);
  });

  it('builds a bounding box around the area', () => {
    const [west, south, east, north] = serviceAreaBounds(uyo, 1);
    expect(north - ibomPlaza.lat).toBeCloseTo(15 / 111.32, 6);
    expect(ibomPlaza.lat - south).toBeCloseTo(15 / 111.32, 6);
    expect(east - ibomPlaza.lng).toBeCloseTo(ibomPlaza.lng - west, 6);
    expect(east - ibomPlaza.lng).toBeGreaterThan(north - ibomPlaza.lat);
  });
});
