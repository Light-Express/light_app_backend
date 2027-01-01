import type { Coordinates } from '../../../domain';

/** A drivable route through the given points, in order. */
export interface RoadRoute {
  /** Total driving distance. */
  distanceKm: number;
  /** Driving distance of each leg (point i to point i+1). */
  legsKm: number[];
  /** The line to draw along real roads. */
  geometry: Coordinates[];
  /** `road` = from a routing engine. `estimate` = straight lines, because no engine answered. */
  source: 'road' | 'estimate';
}

/**
 * A routing engine (OpenRouteService today; Google, Valhalla or OSRM later). Returns `null` when it
 * cannot route, so callers fall back to an estimate instead of failing an order.
 */
export abstract class RoutingProvider {
  abstract route(
    points: Coordinates[],
  ): Promise<Omit<RoadRoute, 'source'> | null>;
}
