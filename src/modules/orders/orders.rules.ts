import type { OrderStatus } from '../../domain';
import type { OperatingHours } from '../app-config/app-config.types';
import type { OrdersTab } from './orders.types';

/** The order rules from the plan (§5) and the app (`orderStatus.ts`, `schedule.ts`). Pure functions. */

export const QUOTE_TTL_MS = 10 * 60 * 1000;
export const ORDERS_PAGE_SIZE = 10;
export const RATING_WINDOW_DAYS = 7;
export const ETA_MINUTES = { EXPRESS: 45, STANDARD: 150 } as const;
/** A drop this close to the pickup is the same place. */
export const SAME_PLACE_KM = 0.015;

/** Every status change an order may make. Anything else is a bug in the caller. */
const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ['SCHEDULED', 'SEARCHING_RIDER', 'CANCELLED'],
  SCHEDULED: ['SEARCHING_RIDER', 'CANCELLED'],
  SEARCHING_RIDER: ['RIDER_ASSIGNED', 'UNASSIGNED', 'CANCELLED'],
  UNASSIGNED: ['RIDER_ASSIGNED', 'CANCELLED'],
  // A rider who drops the order sends it back to the search.
  RIDER_ASSIGNED: ['AT_PICKUP', 'SEARCHING_RIDER', 'CANCELLED'],
  AT_PICKUP: ['IN_TRANSIT', 'CANCELLED'],
  // Only support cancels once the package is picked up (the customer is refused by `cancelPolicy`).
  IN_TRANSIT: ['COMPLETED', 'PARTIALLY_COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  PARTIALLY_COMPLETED: [],
  CANCELLED: [],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) =>
  TRANSITIONS[from].includes(to);

export const isClosed = (status: OrderStatus) =>
  status === 'COMPLETED' ||
  status === 'PARTIALLY_COMPLETED' ||
  status === 'CANCELLED';

export function tabFor(status: OrderStatus): Exclude<OrdersTab, 'all'> {
  if (status === 'SCHEDULED') return 'scheduled';
  if (status === 'COMPLETED' || status === 'PARTIALLY_COMPLETED') {
    return 'completed';
  }
  if (status === 'CANCELLED') return 'cancelled';
  return 'active';
}

/** The statuses listed under a tab; `null` for `all`. */
export function statusesFor(tab: OrdersTab, all: readonly OrderStatus[]) {
  if (tab === 'all') return null;
  return all.filter((status) => tabFor(status) === tab);
}

export type CancelPolicy =
  { allowed: true; fee: number } | { allowed: false; reason: string };

/** Free before a rider is assigned, a fee after, refused once the package is picked up. */
export function cancelPolicy(
  status: OrderStatus,
  cancellationFee: number,
): CancelPolicy {
  switch (status) {
    case 'PENDING_PAYMENT':
    case 'SCHEDULED':
    case 'SEARCHING_RIDER':
    case 'UNASSIGNED':
      return { allowed: true, fee: 0 };
    case 'RIDER_ASSIGNED':
    case 'AT_PICKUP':
      return { allowed: true, fee: cancellationFee };
    case 'IN_TRANSIT':
      return {
        allowed: false,
        reason:
          'This order was picked up, so it can only be cancelled by support.',
      };
    default:
      return {
        allowed: false,
        reason: 'This order can no longer be cancelled.',
      };
  }
}

export interface CancellationSplit {
  /** Kept from the Light Credit hold. */
  feeFromCredit: number;
  /** What was paid by card, less its share of the fee, added to Light Credit instead of refunded. */
  cardToCredit: number;
  /** Credit given back: the rest of the hold plus `cardToCredit`. */
  creditReturned: number;
  /** Refunded to the card; 0 when nothing was paid by card or it went to credit. */
  refund: number;
}

/**
 * The fee is kept out of what was paid for the order (the credit hold first, then the card
 * payment), never out of the rest of the balance. A fee cancellation by someone on a Light plan
 * puts everything left into their Light Credit; otherwise the card part is refunded to the card
 * and credit goes back to credit, never to a bank.
 */
export function splitCancellation(input: {
  fee: number;
  total: number;
  creditUsed: number;
  cardPaid: boolean;
  onPlan: boolean;
}): CancellationSplit {
  const feeFromCredit = Math.min(input.fee, input.creditUsed);
  const feeFromCard = input.fee - feeFromCredit;
  const holdLeft = input.creditUsed - feeFromCredit;
  let cardLeft = 0;
  if (input.cardPaid) {
    cardLeft = Math.max(0, input.total - input.creditUsed - feeFromCard);
  }
  if (input.fee > 0 && input.onPlan) {
    return {
      feeFromCredit,
      cardToCredit: cardLeft,
      creditReturned: holdLeft + cardLeft,
      refund: 0,
    };
  }
  return {
    feeFromCredit,
    cardToCredit: 0,
    creditReturned: holdLeft,
    refund: cardLeft,
  };
}

export type RatingCheck =
  { ok: true } | { ok: false; reason: 'NOT_RATEABLE' | 'WINDOW_CLOSED' };

/** Completed orders with a rider, within 7 days of closing. */
export function ratingCheck(
  order: { status: OrderStatus; riderId: string | null; closedAt: Date | null },
  now: Date,
): RatingCheck {
  const finished =
    order.status === 'COMPLETED' || order.status === 'PARTIALLY_COMPLETED';
  if (!finished || !order.riderId) return { ok: false, reason: 'NOT_RATEABLE' };
  const closedAt = order.closedAt?.getTime() ?? now.getTime();
  const windowMs = RATING_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  if (now.getTime() - closedAt > windowMs) {
    return { ok: false, reason: 'WINDOW_CLOSED' };
  }
  return { ok: true };
}

const SCHEDULE_MIN_MS = 60 * 60 * 1000;
const SCHEDULE_MAX_MS = 7 * 24 * 60 * 60 * 1000;
/** Africa/Lagos is UTC+1 all year (no daylight saving). */
const LAGOS_OFFSET_MS = 60 * 60 * 1000;

const toMinutes = (hhmm: string) => {
  const [hours = '0', minutes = '0'] = hhmm.split(':');
  return Number(hours) * 60 + Number(minutes);
};

export function isWithinOperatingHours(date: Date, hours: OperatingHours) {
  const lagos = new Date(date.getTime() + LAGOS_OFFSET_MS);
  const minutes = lagos.getUTCHours() * 60 + lagos.getUTCMinutes();
  return minutes >= toMinutes(hours.start) && minutes <= toMinutes(hours.end);
}

/** The app's `validateSchedule`, with the same messages. `null` means the time is fine. */
export function scheduleProblem(
  date: Date,
  hours: OperatingHours,
  now: Date,
): string | null {
  if (date.getTime() < now.getTime() + SCHEDULE_MIN_MS) {
    return 'Pick a time at least 1 hour from now.';
  }
  if (date.getTime() > now.getTime() + SCHEDULE_MAX_MS) {
    return 'You can schedule up to 7 days ahead.';
  }
  if (!isWithinOperatingHours(date, hours)) {
    return `We deliver between ${hours.start} and ${hours.end}.`;
  }
  return null;
}

/** Nearest first. `Array.prototype.sort` is stable, so equal distances keep the order they were added in. */
export function nearestFirst<T extends { distanceKm: number }>(
  drops: readonly T[],
): T[] {
  return [...drops].sort((a, b) => a.distanceKm - b.distanceKm);
}
