import { StraightLineDistanceService } from './straight-line.adapter';

describe('StraightLineDistanceService', () => {
  it('estimates driving km the way the app does', async () => {
    const distance = new StraightLineDistanceService();
    expect(
      await distance.drivingKm(
        { lat: 5.0377, lng: 7.9128 },
        { lat: 5.0291, lng: 7.9302 },
      ),
    ).toBeCloseTo(2.8, 10);
  });
});
