import {
  chooseRider,
  nearestRiders,
  type OfferRecord,
  ROUND_PAUSE_MS,
} from './dispatch.rules';

const pickup = { lat: 5.0377, lng: 7.9128 };
/** About 0.111 km per 0.001° of latitude. */
const rider = (id: string, kmNorth: number) => ({
  id,
  lat: pickup.lat + kmNorth / 111.2,
  lng: pickup.lng,
});

const now = new Date('2026-12-22T10:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);
const settings = { maxOffersPerRound: 5 };

const offer = (
  riderId: string,
  round: number,
  status: OfferRecord['status'] = 'DECLINED',
  closedMsAgo = 1000,
): OfferRecord => ({
  riderId,
  status,
  round,
  expiresAt:
    status === 'OFFERED' ? new Date(now.getTime() + 20_000) : ago(closedMsAgo),
  respondedAt: status === 'OFFERED' ? null : ago(closedMsAgo),
});

describe('dispatch rules', () => {
  describe('nearestRiders', () => {
    it('keeps riders within the radius, nearest first', () => {
      const ranked = nearestRiders(
        [
          rider('far', 4.5),
          rider('near', 0.5),
          rider('out', 6),
          rider('mid', 2),
        ],
        pickup,
        5,
      );
      expect(ranked.map((r) => r.id)).toEqual(['near', 'mid', 'far']);
      expect(ranked[0].distanceKm).toBeCloseTo(0.5, 1);
    });

    it('breaks distance ties by id, so the choice is stable', () => {
      const ranked = nearestRiders([rider('b', 1), rider('a', 1)], pickup, 5);
      expect(ranked.map((r) => r.id)).toEqual(['a', 'b']);
    });
  });

  describe('chooseRider', () => {
    const ranked = nearestRiders(
      [rider('r1', 0.5), rider('r2', 1), rider('r3', 2)],
      pickup,
      5,
    );

    it('asks the nearest rider first', () => {
      expect(chooseRider([], ranked, settings, now)).toEqual({
        riderId: 'r1',
        round: 1,
      });
    });

    it('asks nobody while an offer is open', () => {
      expect(
        chooseRider([offer('r1', 1, 'OFFERED')], ranked, settings, now),
      ).toBeNull();
    });

    it('treats an open offer past its time as closed', () => {
      const stale: OfferRecord = {
        riderId: 'r1',
        status: 'OFFERED',
        round: 1,
        expiresAt: ago(1),
        respondedAt: null,
      };
      expect(chooseRider([stale], ranked, settings, now)).toEqual({
        riderId: 'r2',
        round: 1,
      });
    });

    it('moves to the next nearest rider after a decline or timeout', () => {
      const history = [offer('r1', 1, 'DECLINED'), offer('r2', 1, 'EXPIRED')];
      expect(chooseRider(history, ranked, settings, now)).toEqual({
        riderId: 'r3',
        round: 1,
      });
    });

    it('stops after 5 offers in a round, then starts again a minute later', () => {
      const five = ['a', 'b', 'c', 'd', 'e'].map((id) => offer(id, 1));
      expect(chooseRider(five, ranked, settings, now)).toBeNull();

      const old = ['a', 'b', 'c', 'd', 'e'].map((id) =>
        offer(id, 1, 'EXPIRED', ROUND_PAUSE_MS),
      );
      expect(chooseRider(old, ranked, settings, now)).toEqual({
        riderId: 'r1',
        round: 2,
      });
    });

    it('also pauses when everyone near was already asked this round', () => {
      const asked = ['r1', 'r2', 'r3'].map((id) => offer(id, 1));
      expect(chooseRider(asked, ranked, settings, now)).toBeNull();
      const later = ['r1', 'r2', 'r3'].map((id) =>
        offer(id, 1, 'DECLINED', ROUND_PAUSE_MS + 1),
      );
      expect(chooseRider(later, ranked, settings, now)).toEqual({
        riderId: 'r1',
        round: 2,
      });
    });

    it('waits when nobody is free nearby', () => {
      expect(chooseRider([], [], settings, now)).toBeNull();
    });
  });
});
