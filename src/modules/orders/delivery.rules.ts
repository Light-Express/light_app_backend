import { timingSafeEqual } from 'node:crypto';
import { RIDER_SPEED_KMH } from '../../common/geo';
import type { OrderStatus, StopStatus } from '../../domain';

/** Delivery rules for riders: stop order, OTP tries, outcome, ETA. Pure functions. */

export const MAX_OTP_ATTEMPTS = 5;

/** The rider is on the order: the customer sees the rider's phone and location. */
export const RIDING_STATUSES: readonly OrderStatus[] = [
  'RIDER_ASSIGNED',
  'AT_PICKUP',
  'IN_TRANSIT',
];

export const isRiding = (status: OrderStatus) =>
  RIDING_STATUSES.includes(status);

/** Every move a drop may make. PENDING → EN_ROUTE happens on its own when the drop before closes. */
const STOP_TRANSITIONS: Record<StopStatus, readonly StopStatus[]> = {
  PENDING: ['EN_ROUTE'],
  EN_ROUTE: ['ARRIVED', 'FAILED'],
  ARRIVED: ['DELIVERED', 'FAILED'],
  DELIVERED: [],
  FAILED: ['RETURNED'],
  RETURNED: [],
};

export const canMoveStop = (from: StopStatus, to: StopStatus) =>
  STOP_TRANSITIONS[from].includes(to);

/** Still to be visited. */
export const isOpenStop = (status: StopStatus) =>
  status === 'PENDING' || status === 'EN_ROUTE' || status === 'ARRIVED';

interface DropState {
  id: string;
  sequence: number;
  status: StopStatus;
}

/**
 * The drop the rider is on: the first open one by sequence. Drops are visited in order, so only
 * this one can be marked arrived, delivered or failed.
 */
export function currentDrop<T extends DropState>(
  drops: readonly T[],
): T | null {
  const ordered = [...drops].sort((a, b) => a.sequence - b.sequence);
  return ordered.find((drop) => isOpenStop(drop.status)) ?? null;
}

/**
 * How the order ends once no drop is open: every drop delivered → COMPLETED, otherwise
 * PARTIALLY_COMPLETED. `null` while a drop is still open.
 */
export function deliveryOutcome(
  drops: readonly DropState[],
): 'COMPLETED' | 'PARTIALLY_COMPLETED' | null {
  if (drops.some((drop) => isOpenStop(drop.status))) return null;
  return drops.every((drop) => drop.status === 'DELIVERED')
    ? 'COMPLETED'
    : 'PARTIALLY_COMPLETED';
}

/** Minutes to ride `km` at 25 km/h, at least 1. */
export function etaMinutesFor(km: number): number {
  return Math.max(1, Math.round((km / RIDER_SPEED_KMH) * 60));
}

/** Constant-time comparison of the code the rider typed with the stored one. */
export function otpMatches(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given.trim());
  return a.length === b.length && timingSafeEqual(a, b);
}
