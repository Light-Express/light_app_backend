import { haversineKm, type CircleArea } from '../../../common/geo';
import type { Coordinates } from '../../../domain';
import type { PlacePrediction } from '../places.types';

/** The fields of a landmark that matching needs. */
export interface LandmarkRecord extends Coordinates {
  id: string;
  name: string;
  aliases: string[];
  address: string;
}

/** Same edge-of-town allowance as the geocoder results. */
const AREA_FACTOR = 1.5;

/** Lower case, no accents or punctuation, single spaces: "Uni-Uyo (Town)" → "uni uyo town". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** 0 = best. `null` = no match. */
function score(
  query: string,
  tokens: string[],
  names: string[],
): number | null {
  let best: number | null = null;
  for (const name of names) {
    let value: number | null = null;
    if (name === query) value = 0;
    else if (name.startsWith(query)) value = 1;
    else if (name.split(' ').some((word) => word.startsWith(query))) value = 2;
    else if (name.includes(query)) value = 3;
    else if (tokens.every((token) => name.includes(token))) value = 4;
    if (value !== null && (best === null || value < best)) best = value;
  }
  return best;
}

/** Landmarks matching the text, best first, only inside the service area. */
export function matchLandmarks(
  landmarks: LandmarkRecord[],
  rawQuery: string,
  area: CircleArea,
  limit: number,
): LandmarkRecord[] {
  const query = normalize(rawQuery);
  if (query.length < 2) return [];
  const tokens = query.split(' ');
  const scored: Array<{ landmark: LandmarkRecord; value: number }> = [];
  for (const landmark of landmarks) {
    if (haversineKm(landmark, area.center) > area.radiusKm * AREA_FACTOR)
      continue;
    const value = score(query, tokens, [
      normalize(landmark.name),
      ...landmark.aliases.map(normalize),
    ]);
    if (value !== null) scored.push({ landmark, value });
  }
  scored.sort(
    (a, b) =>
      a.value - b.value || a.landmark.name.localeCompare(b.landmark.name),
  );
  return scored.slice(0, limit).map((entry) => entry.landmark);
}

/** Every landmark inside the service area, A to Z: the list people browse when a search finds nothing. */
export function listLandmarks(
  landmarks: LandmarkRecord[],
  area: CircleArea,
  limit: number,
): LandmarkRecord[] {
  return landmarks
    .filter(
      (landmark) =>
        haversineKm(landmark, area.center) <= area.radiusKm * AREA_FACTOR,
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, limit);
}

/** The nearest landmark within `maxKm` of the point, if any. */
export function landmarkNear(
  landmarks: LandmarkRecord[],
  point: Coordinates,
  maxKm: number,
): LandmarkRecord | null {
  let nearest: LandmarkRecord | null = null;
  let best = maxKm;
  for (const landmark of landmarks) {
    const distance = haversineKm(landmark, point);
    if (distance <= best) {
      best = distance;
      nearest = landmark;
    }
  }
  return nearest;
}

export function landmarkToPrediction(
  landmark: LandmarkRecord,
  areaName: string,
): PlacePrediction {
  return {
    placeId: `landmark:${landmark.id}`,
    primary: landmark.name,
    secondary: areaName,
    address: landmark.address,
    lat: landmark.lat,
    lng: landmark.lng,
  };
}
