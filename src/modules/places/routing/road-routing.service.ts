import { Injectable } from '@nestjs/common';
import { CacheService } from '../../../common/cache/cache.service';
import { estimatedDrivingKm } from '../../../common/geo';
import type { Coordinates } from '../../../domain';
import { DistanceService } from '../distance/distance.port';
import { RoutingProvider, type RoadRoute } from './routing.port';

const CACHE_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Same roads, same answer: about 1 metre of precision is plenty for a cache key. */
export const routeCacheKey = (points: Coordinates[]) =>
  `route:${points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join('|')}`;

/** Straight lines and the 1.3 road factor: what we show when no routing engine can answer. */
export function estimateRoute(points: Coordinates[]): RoadRoute {
  const legsKm = points
    .slice(1)
    .map((p, i) => estimatedDrivingKm(points[i]!, p));
  const round = (km: number) => Math.round(km * 10) / 10;
  return {
    distanceKm: round(legsKm.reduce((sum, km) => sum + km, 0)),
    legsKm,
    geometry: points,
    source: 'estimate',
  };
}

/**
 * Road routes with a cache and a safe fallback. The app draws `geometry`; orders price with
 * `drivingKm`. Estimates are never cached, so a routing outage heals itself.
 */
@Injectable()
export class RoadRoutingService extends DistanceService {
  constructor(
    private readonly provider: RoutingProvider,
    private readonly cache: CacheService,
  ) {
    super();
  }

  async route(points: Coordinates[]): Promise<RoadRoute> {
    const key = routeCacheKey(points);
    const cached = await this.cache.get<RoadRoute>(key);
    if (cached) return cached;

    const found = await this.provider.route(points);
    if (!found) return estimateRoute(points);

    const route: RoadRoute = { ...found, source: 'road' };
    await this.cache.set(key, route, CACHE_TTL_SECONDS);
    return route;
  }

  async drivingKm(from: Coordinates, to: Coordinates): Promise<number> {
    return (await this.route([from, to])).distanceKm;
  }
}
