import type { Coordinates } from '../../../domain';

/**
 * Driving distance between two points, used by orders for pricing. Orders depend on this class
 * only, so a routing API (OSRM, Mapbox) can replace the estimate without touching them.
 */
export abstract class DistanceService {
  abstract drivingKm(from: Coordinates, to: Coordinates): Promise<number>;
}
