import { Logger } from '@nestjs/common';
import type { Coordinates } from '../../../domain';
import { RoutingProvider, type RoadRoute } from './routing.port';

const TIMEOUT_MS = 8000;
/** Enough detail for a phone map; a long route is thinned to about this many points. */
const MAX_POINTS = 700;
const SNAP_RADII_M = [350, 1500];

interface OrsResponse {
  features?: Array<{
    geometry?: { coordinates?: Array<[number, number]> };
    properties?: { segments?: Array<{ distance?: number }> };
  }>;
}

/** Keeps the first and last point and spreads the rest evenly. */
export function thin<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const step = (items.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => items[Math.round(i * step)]!);
}

/**
 * Turns an OpenRouteService directions answer into our route. GeoJSON order is `[lng, lat]`: the swap
 * is done here, once. `null` when the answer has no usable line or distances.
 */
export function orsToRoute(
  body: OrsResponse,
  legCount: number,
): Omit<RoadRoute, 'source'> | null {
  const feature = body.features?.[0];
  const line = feature?.geometry?.coordinates;
  const segments = feature?.properties?.segments;
  if (!line || line.length < 2 || !segments || segments.length !== legCount) {
    return null;
  }
  const legsKm = segments.map((s) => (s.distance ?? NaN) / 1000);
  if (legsKm.some((km) => !Number.isFinite(km))) return null;
  const round = (km: number) => Math.round(km * 10) / 10;
  return {
    distanceKm: round(legsKm.reduce((sum, km) => sum + km, 0)),
    legsKm: legsKm.map(round),
    geometry: thin(line, MAX_POINTS).map(([lng, lat]) => ({ lat, lng })),
  };
}

/**
 * Road routes from openrouteservice (HeiGIT), at https://api.heigit.org/openrouteservice (the old
 * api.openrouteservice.org answers 410). The key goes in the `Authorization` header. Free plan: 2,000 a day.
 */
export class OpenRouteServiceProvider extends RoutingProvider {
  private readonly logger = new Logger(OpenRouteServiceProvider.name);

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string,
  ) {
    super();
  }

  async route(
    points: Coordinates[],
  ): Promise<Omit<RoadRoute, 'source'> | null> {
    // Pins are often a little off the road: look 350 m, then 1.5 km, before giving up.
    for (const radius of SNAP_RADII_M) {
      const result = await this.ask(points, radius);
      if (result !== 'NO_ROAD') return result;
    }
    return null;
  }

  private async ask(
    points: Coordinates[],
    radius: number,
  ): Promise<Omit<RoadRoute, 'source'> | null | 'NO_ROAD'> {
    try {
      const response = await fetch(
        `${this.baseUrl.replace(/\/$/, '')}/v2/directions/driving-car/geojson`,
        {
          method: 'POST',
          headers: {
            Authorization: this.apiKey,
            'Content-Type': 'application/json',
          },
          // Do not send `instructions: false`: the answer then has no per-leg `segments`.
          body: JSON.stringify({
            coordinates: points.map((p) => [p.lng, p.lat]),
            radiuses: points.map(() => radius),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      // 404 / code 2010: no road within the radius of a point.
      if (response.status === 404) return 'NO_ROAD';
      if (!response.ok) {
        this.logger.warn(`Routing service answered ${response.status}`);
        return null;
      }
      return orsToRoute(
        (await response.json()) as OrsResponse,
        points.length - 1,
      );
    } catch (error) {
      this.logger.warn(`Routing service failed: ${(error as Error).message}`);
      return null;
    }
  }
}
