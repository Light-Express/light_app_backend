import { ORDER_STATUSES } from '../../domain';
import { dropPrice, subtotalFor } from '../pricing/pricing.rules';
import { DEFAULT_PRICING } from '../pricing/pricing.service';
import {
  canTransition,
  cancelPolicy,
  isWithinOperatingHours,
  nearestFirst,
  ratingCheck,
  scheduleProblem,
  splitCancellation,
  statusesFor,
  tabFor,
} from './orders.rules';

const HOURS = { start: '07:00', end: '21:00' };
const DAY_MS = 24 * 60 * 60 * 1000;
/** A Lagos wall-clock time (UTC+1) as a Date. */
const lagos = (iso: string) => new Date(`${iso}+01:00`);

describe('order rules', () => {
  describe('quote pricing', () => {
    it.each([
      ['STANDARD', 1, 1500],
      ['STANDARD', 3, 2100],
      ['STANDARD', 10, 4200],
      ['EXPRESS', 1, 2500],
      ['EXPRESS', 3, 3200],
      ['EXPRESS', 10, 5650],
    ] as const)('%s with %i drops costs %i', (type, drops, total) => {
      expect(subtotalFor(DEFAULT_PRICING, type, drops)).toBe(total);
    });

    it('sorts drops nearest first and keeps ties in the order they were added', () => {
      const sorted = nearestFirst([
        { clientId: 'far', distanceKm: 5 },
        { clientId: 'tie-a', distanceKm: 2 },
        { clientId: 'near', distanceKm: 1 },
        { clientId: 'tie-b', distanceKm: 2 },
      ]);
      expect(sorted.map((drop) => drop.clientId)).toEqual([
        'near',
        'tie-a',
        'tie-b',
        'far',
      ]);
      expect(dropPrice(DEFAULT_PRICING, 'STANDARD', 2)).toBe(300);
    });
  });

  describe('state machine', () => {
    it('allows the lifecycle and refuses jumps', () => {
      expect(canTransition('PENDING_PAYMENT', 'SEARCHING_RIDER')).toBe(true);
      expect(canTransition('PENDING_PAYMENT', 'SCHEDULED')).toBe(true);
      expect(canTransition('SEARCHING_RIDER', 'UNASSIGNED')).toBe(true);
      expect(canTransition('IN_TRANSIT', 'PARTIALLY_COMPLETED')).toBe(true);
      expect(canTransition('PENDING_PAYMENT', 'COMPLETED')).toBe(false);
      expect(canTransition('COMPLETED', 'CANCELLED')).toBe(false);
      expect(canTransition('CANCELLED', 'SEARCHING_RIDER')).toBe(false);
    });
  });

  describe('tabs', () => {
    it('puts every status under one tab', () => {
      expect(tabFor('SCHEDULED')).toBe('scheduled');
      expect(tabFor('COMPLETED')).toBe('completed');
      expect(tabFor('PARTIALLY_COMPLETED')).toBe('completed');
      expect(tabFor('CANCELLED')).toBe('cancelled');
      for (const status of [
        'PENDING_PAYMENT',
        'SEARCHING_RIDER',
        'UNASSIGNED',
        'RIDER_ASSIGNED',
        'AT_PICKUP',
        'IN_TRANSIT',
      ] as const) {
        expect(tabFor(status)).toBe('active');
      }
    });

    it('lists the statuses of a tab, and none for all', () => {
      expect(statusesFor('completed', ORDER_STATUSES)).toEqual([
        'COMPLETED',
        'PARTIALLY_COMPLETED',
      ]);
      expect(statusesFor('all', ORDER_STATUSES)).toBeNull();
    });
  });

  describe('cancellation', () => {
    it('is free before a rider, charged after, refused once picked up', () => {
      expect(cancelPolicy('SEARCHING_RIDER', 300)).toEqual({
        allowed: true,
        fee: 0,
      });
      expect(cancelPolicy('AT_PICKUP', 300)).toEqual({
        allowed: true,
        fee: 300,
      });
      expect(cancelPolicy('IN_TRANSIT', 300)).toEqual({
        allowed: false,
        reason:
          'This order was picked up, so it can only be cancelled by support.',
      });
      expect(cancelPolicy('COMPLETED', 300)).toMatchObject({ allowed: false });
    });

    it.each([
      // fee, total, creditUsed, cardPaid, onPlan → feeFromCredit, cardToCredit, creditReturned, refund
      ['free, card only', 0, 2600, 0, true, false, 0, 0, 0, 2600],
      ['free, card only, on a plan', 0, 2600, 0, true, true, 0, 0, 0, 2600],
      ['free, mixed', 0, 2600, 1000, true, true, 0, 0, 1000, 1600],
      ['fee, card only, no plan', 1000, 2600, 0, true, false, 0, 0, 0, 1600],
      [
        'fee, card only, on a plan',
        1000,
        2600,
        0,
        true,
        true,
        0,
        1600,
        1600,
        0,
      ],
      ['fee, credit only', 1000, 2600, 2600, true, true, 1000, 0, 1600, 0],
      [
        'fee, mixed, on a plan',
        1000,
        2600,
        1500,
        true,
        true,
        1000,
        1100,
        1600,
        0,
      ],
      [
        'fee bigger than the credit',
        1000,
        2600,
        200,
        true,
        true,
        200,
        1600,
        1600,
        0,
      ],
      [
        'fee, mixed, plan lapsed',
        1000,
        2600,
        1500,
        true,
        false,
        1000,
        0,
        500,
        1100,
      ],
      ['card not paid yet', 0, 2600, 1000, false, true, 0, 0, 1000, 0],
    ])(
      '%s',
      (
        _name,
        fee,
        total,
        creditUsed,
        cardPaid,
        onPlan,
        feeFromCredit,
        cardToCredit,
        creditReturned,
        refund,
      ) => {
        expect(
          splitCancellation({ fee, total, creditUsed, cardPaid, onPlan }),
        ).toEqual({ feeFromCredit, cardToCredit, creditReturned, refund });
      },
    );
  });

  describe('rating', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    const done = { status: 'COMPLETED' as const, riderId: 'rider-1' };

    it('is open for 7 days after completion', () => {
      expect(
        ratingCheck(
          { ...done, closedAt: new Date(now.getTime() - 7 * DAY_MS) },
          now,
        ),
      ).toEqual({ ok: true });
      expect(
        ratingCheck(
          { ...done, closedAt: new Date(now.getTime() - 7 * DAY_MS - 1) },
          now,
        ),
      ).toEqual({ ok: false, reason: 'WINDOW_CLOSED' });
    });

    it('needs a finished delivery with a rider', () => {
      expect(
        ratingCheck(
          { status: 'IN_TRANSIT', riderId: 'rider-1', closedAt: null },
          now,
        ),
      ).toEqual({ ok: false, reason: 'NOT_RATEABLE' });
      expect(
        ratingCheck({ status: 'COMPLETED', riderId: null, closedAt: now }, now),
      ).toEqual({ ok: false, reason: 'NOT_RATEABLE' });
    });
  });

  describe('scheduling', () => {
    const now = lagos('2026-12-21T10:00:00');

    it('needs at least 1 hour', () => {
      expect(
        scheduleProblem(lagos('2026-12-21T11:00:00'), HOURS, now),
      ).toBeNull();
      expect(scheduleProblem(lagos('2026-12-21T10:59:00'), HOURS, now)).toBe(
        'Pick a time at least 1 hour from now.',
      );
    });

    it('allows up to 7 days ahead', () => {
      expect(
        scheduleProblem(lagos('2026-12-28T10:00:00'), HOURS, now),
      ).toBeNull();
      expect(scheduleProblem(lagos('2026-12-28T10:01:00'), HOURS, now)).toBe(
        'You can schedule up to 7 days ahead.',
      );
    });

    it('stays inside operating hours in Lagos time, both ends included', () => {
      expect(isWithinOperatingHours(lagos('2026-12-22T07:00:00'), HOURS)).toBe(
        true,
      );
      expect(isWithinOperatingHours(lagos('2026-12-22T21:00:00'), HOURS)).toBe(
        true,
      );
      expect(scheduleProblem(lagos('2026-12-22T06:59:00'), HOURS, now)).toBe(
        'We deliver between 07:00 and 21:00.',
      );
      expect(scheduleProblem(lagos('2026-12-22T21:01:00'), HOURS, now)).toBe(
        'We deliver between 07:00 and 21:00.',
      );
    });
  });
});
