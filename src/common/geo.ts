import type { Coordinates } from '../domain';

/**
 * Distance and service-area maths, ported from the app's `shared/utils/geo.ts` so both sides
 * give the same answers. Pure functions: no NestJS, no network.
 */

const EARTH_RADIUS_KM = 6371;
const KM_PER_DEGREE_LAT = 111.32;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** A circular zone, such as the Uyo service area. */
export interface CircleArea {
  center: Coordinates;
  radiusKm: number;
}

/** Straight-line distance between two points, in km. */
export function haversineKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) *
      Math.cos(toRadians(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/** Roads are longer than straight lines. */
export const ROAD_FACTOR = 1.3;

/** Straight line × 1.3, rounded to 0.1 km: the app's `estimatedDrivingKm`. */
export function estimatedDrivingKm(a: Coordinates, b: Coordinates): number {
  return Math.round(haversineKm(a, b) * ROAD_FACTOR * 10) / 10;
}

/** Average rider speed in town, for per-leg ETAs while riding. */
export const RIDER_SPEED_KMH = 25;

export function rideMinutes(km: number): number {
  return Math.ceil((km / RIDER_SPEED_KMH) * 60);
}

export function isInServiceArea(point: Coordinates, area: CircleArea): boolean {
  return haversineKm(point, area.center) <= area.radiusKm;
}

/** `[west, south, east, north]` around the circle. `margin` 1.1 adds 10% on every side. */
export function serviceAreaBounds(
  area: CircleArea,
  margin = 1.1,
): [number, number, number, number] {
  const radius = area.radiusKm * margin;
  const dLat = radius / KM_PER_DEGREE_LAT;
  const dLng =
    radius / (KM_PER_DEGREE_LAT * Math.cos(toRadians(area.center.lat)));
  return [
    area.center.lng - dLng,
    area.center.lat - dLat,
    area.center.lng + dLng,
    area.center.lat + dLat,
  ];
}
