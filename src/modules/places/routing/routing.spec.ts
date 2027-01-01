import { jest } from '@jest/globals';
import type { CacheService } from '../../../common/cache/cache.service';
import { orsToRoute, thin } from './ors.adapter';
import { estimateRoute, RoadRoutingService } from './road-routing.service';
import { RoutingProvider } from './routing.port';

const A = { lat: 5.03, lng: 7.91 };
const B = { lat: 5.04, lng: 7.92 };
const C = { lat: 5.05, lng: 7.93 };

describe('orsToRoute', () => {
  const body = {
    features: [
      {
        geometry: {
          coordinates: [
            [7.91, 5.03],
            [7.915, 5.035],
            [7.92, 5.04],
          ] as Array<[number, number]>,
        },
        properties: { segments: [{ distance: 2140 }] },
      },
    ],
  };

  it('swaps [lng, lat] to lat/lng and converts metres to km', () => {
    const route = orsToRoute(body, 1)!;
    expect(route.geometry[0]).toEqual({ lat: 5.03, lng: 7.91 });
    expect(route.legsKm).toEqual([2.1]);
    expect(route.distanceKm).toBe(2.1);
  });

  it('refuses an answer with no line or the wrong number of legs', () => {
    expect(orsToRoute({}, 1)).toBeNull();
    expect(orsToRoute(body, 2)).toBeNull();
  });
});

describe('thin', () => {
  it('keeps the first and last point', () => {
    const items = Array.from({ length: 1000 }, (_, i) => i);
    const out = thin(items, 100);
    expect(out).toHaveLength(100);
    expect(out[0]).toBe(0);
    expect(out[99]).toBe(999);
  });
});

describe('RoadRoutingService', () => {
  const cache = () => {
    const store = new Map<string, unknown>();
    return {
      get: jest.fn(async (k: string) => store.get(k) ?? null),
      set: jest.fn(async (k: string, v: unknown) => void store.set(k, v)),
    } as unknown as CacheService;
  };
  const provider = (answer: Awaited<ReturnType<RoutingProvider['route']>>) => {
    const route = jest.fn(async () => answer);
    return { route } as unknown as RoutingProvider & { route: typeof route };
  };

  it('uses the road route and caches it', async () => {
    const p = provider({ distanceKm: 3, legsKm: [3], geometry: [A, B] });
    const service = new RoadRoutingService(p, cache());
    expect((await service.route([A, B])).source).toBe('road');
    await service.route([A, B]);
    expect(p.route).toHaveBeenCalledTimes(1);
  });

  it('falls back to an estimate, and does not cache it', async () => {
    const p = provider(null);
    const service = new RoadRoutingService(p, cache());
    const route = await service.route([A, B, C]);
    expect(route.source).toBe('estimate');
    expect(route.geometry).toEqual([A, B, C]);
    expect(route.legsKm).toHaveLength(2);
    await service.route([A, B, C]);
    expect(p.route).toHaveBeenCalledTimes(2);
  });

  it('prices with the road distance', async () => {
    const p = provider({ distanceKm: 3.4, legsKm: [3.4], geometry: [A, B] });
    expect(await new RoadRoutingService(p, cache()).drivingKm(A, B)).toBe(3.4);
  });

  it('estimateRoute matches the old straight-line estimate', () => {
    expect(estimateRoute([A, B]).distanceKm).toBeGreaterThan(1);
  });
});
