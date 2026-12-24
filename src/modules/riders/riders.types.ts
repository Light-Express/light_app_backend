import type { DeliveryType, RiderStatus } from '../../domain';
import type { RiderFix } from '../../common/ports/rider-directory.port';

/** Shapes for Light Rider and Light Admin (provisional until those apps are specced). */

/** A rider as they and support see themselves. */
export interface RiderAccountResponse {
  id: string;
  userId: string;
  name: string;
  phone: string;
  photoUrl: string | null;
  vehicle: string;
  plateNumber: string;
  rating: number;
  ratingCount: number;
  status: RiderStatus;
  location: RiderFix | null;
}

export interface RiderStatusResponse {
  status: RiderStatus;
}

export interface OfferPickup {
  address: string;
  lat: number;
  lng: number;
}

/** GET /rider/offers: a request to take an order. */
export interface OfferResponse {
  id: string;
  orderId: string;
  code: string;
  deliveryType: DeliveryType;
  pickup: OfferPickup;
  drops: number;
  /** Straight line from the rider to the pickup. */
  distanceKm: number | null;
  expiresAt: string;
}

/** POST /rider/location */
export interface LocationResponse {
  /** To the next stop, while on an order. */
  etaMinutes?: number;
}
