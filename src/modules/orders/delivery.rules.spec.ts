import type { StopStatus } from '../../domain';
import {
  canMoveStop,
  currentDrop,
  deliveryOutcome,
  etaMinutesFor,
  isRiding,
  otpMatches,
} from './delivery.rules';

const drops = (...statuses: StopStatus[]) =>
  statuses.map((status, index) => ({
    id: `d${index + 1}`,
    sequence: index + 1,
    status,
  }));

describe('delivery rules', () => {
  describe('stop sequencing', () => {
    it('works on the first drop that is still open, in sequence order', () => {
      expect(currentDrop(drops('EN_ROUTE', 'PENDING'))?.id).toBe('d1');
      expect(currentDrop(drops('DELIVERED', 'PENDING', 'PENDING'))?.id).toBe(
        'd2',
      );
      expect(currentDrop(drops('FAILED', 'ARRIVED'))?.id).toBe('d2');
      expect(currentDrop(drops('DELIVERED', 'RETURNED'))).toBeNull();
    });

    it('ignores the order the drops are listed in', () => {
      const shuffled = drops('PENDING', 'PENDING').reverse();
      expect(currentDrop(shuffled)?.id).toBe('d1');
    });

    it.each([
      ['PENDING', 'EN_ROUTE', true],
      ['EN_ROUTE', 'ARRIVED', true],
      ['ARRIVED', 'DELIVERED', true],
      ['EN_ROUTE', 'FAILED', true],
      ['ARRIVED', 'FAILED', true],
      ['FAILED', 'RETURNED', true],
      ['PENDING', 'DELIVERED', false],
      ['EN_ROUTE', 'DELIVERED', false],
      ['DELIVERED', 'FAILED', false],
      ['RETURNED', 'EN_ROUTE', false],
    ] as const)('%s → %s allowed: %s', (from, to, allowed) => {
      expect(canMoveStop(from, to)).toBe(allowed);
    });
  });

  describe('outcome', () => {
    it('waits while a drop is open', () => {
      expect(deliveryOutcome(drops('DELIVERED', 'ARRIVED'))).toBeNull();
      expect(deliveryOutcome(drops('FAILED', 'PENDING'))).toBeNull();
    });

    it('completes when every drop is delivered', () => {
      expect(deliveryOutcome(drops('DELIVERED', 'DELIVERED'))).toBe(
        'COMPLETED',
      );
    });

    it('is partial when any drop failed or came back', () => {
      expect(deliveryOutcome(drops('DELIVERED', 'FAILED'))).toBe(
        'PARTIALLY_COMPLETED',
      );
      expect(deliveryOutcome(drops('RETURNED', 'DELIVERED'))).toBe(
        'PARTIALLY_COMPLETED',
      );
      expect(deliveryOutcome(drops('FAILED'))).toBe('PARTIALLY_COMPLETED');
    });
  });

  it.each([
    [0, 1],
    [0.1, 1],
    [5, 12],
    [12.5, 30],
  ])('%d km at 25 km/h is %i min (at least 1)', (km, minutes) => {
    expect(etaMinutesFor(km)).toBe(minutes);
  });

  it('checks delivery codes exactly', () => {
    expect(otpMatches('012345', '012345')).toBe(true);
    expect(otpMatches('012345', ' 012345 ')).toBe(true);
    expect(otpMatches('012345', '12345')).toBe(false);
    expect(otpMatches('012345', '012346')).toBe(false);
    expect(otpMatches('012345', '')).toBe(false);
  });

  it('shows the rider only while they are on the order', () => {
    expect(isRiding('RIDER_ASSIGNED')).toBe(true);
    expect(isRiding('AT_PICKUP')).toBe(true);
    expect(isRiding('IN_TRANSIT')).toBe(true);
    expect(isRiding('SEARCHING_RIDER')).toBe(false);
    expect(isRiding('COMPLETED')).toBe(false);
    expect(isRiding('CANCELLED')).toBe(false);
  });
});
