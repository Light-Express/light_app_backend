import { haversineKm } from '../../../common/geo';
import type { Coordinates, OfferStatus } from '../../../domain';
import type { DispatchSettings } from '../../app-config/app-config.types';

/** Who gets an order next. Pure functions. */

/** A finished round waits this long before the same riders are asked again. */
export const ROUND_PAUSE_MS = 60 * 1000;

export interface RiderPosition {
  id: string;
  lat: number;
  lng: number;
}

export interface RankedRider {
  id: string;
  /** Straight line to the pickup. */
  distanceKm: number;
}

/** Riders within `radiusKm` of the pickup, nearest first. */
export function nearestRiders(
  riders: readonly RiderPosition[],
  pickup: Coordinates,
  radiusKm: number,
): RankedRider[] {
  return riders
    .map((rider) => ({ id: rider.id, distanceKm: haversineKm(rider, pickup) }))
    .filter((rider) => rider.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || a.id.localeCompare(b.id));
}

export interface OfferRecord {
  riderId: string;
  status: OfferStatus;
  round: number;
  expiresAt: Date;
  respondedAt: Date | null;
}

export interface OfferChoice {
  riderId: string;
  round: number;
}

/**
 * Who to ask next, from `ranked` (nearest first, already free). One rider at a time: while an
 * offer is open, nobody. A round asks up to `maxOffersPerRound` riders once each; when it is used
 * up, or nobody new is near, the order waits a minute and starts a new round with everyone.
 */
export function chooseRider(
  offers: readonly OfferRecord[],
  ranked: readonly RankedRider[],
  settings: Pick<DispatchSettings, 'maxOffersPerRound'>,
  now: Date,
): OfferChoice | null {
  const open = offers.some(
    (offer) => offer.status === 'OFFERED' && offer.expiresAt > now,
  );
  if (open || ranked.length === 0) return null;

  const round = offers.reduce((max, offer) => Math.max(max, offer.round), 0);
  if (round === 0) return { riderId: ranked[0].id, round: 1 };

  const inRound = offers.filter((offer) => offer.round === round);
  const asked = new Set(inRound.map((offer) => offer.riderId));
  const untried = ranked.find((rider) => !asked.has(rider.id));
  if (inRound.length < settings.maxOffersPerRound && untried) {
    return { riderId: untried.id, round };
  }

  const lastClosed = Math.max(
    ...inRound.map((offer) =>
      Math.min(
        (offer.respondedAt ?? offer.expiresAt).getTime(),
        offer.expiresAt.getTime(),
      ),
    ),
  );
  if (now.getTime() - lastClosed < ROUND_PAUSE_MS) return null;
  return { riderId: ranked[0].id, round: round + 1 };
}
