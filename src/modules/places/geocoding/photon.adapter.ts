import { haversineKm, serviceAreaBounds } from '../../../common/geo';
import type { Coordinates } from '../../../domain';
import type { PlacePrediction, PlaceSearchOptions } from '../places.types';
import { GeocodingProvider } from './geocoding.port';

const TIMEOUT_MS = 6000;
const RESULT_LIMIT = 8;
const SEARCH_RADIUS_FACTOR = 1.5;
/** Identifies us to the public server, which asks for it. */
const USER_AGENT = 'LightExpress-backend/1.0 (support@lightexpress.ng)';

/** The parts of a Photon (GeoJSON) feature we use. */
export interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    city?: string;
    countrycode?: string;
  };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

const clean = (parts: Array<string | undefined>) =>
  parts.filter((part): part is string => !!part?.trim());

/**
 * "University of Uyo" on "Ikpa Road", Uyo → title "University of Uyo", address
 * "University of Uyo, Ikpa Road, Uyo". `null` when the feature has no name or position.
 * GeoJSON order is `[lng, lat]`: the swap is done here, once.
 */
export function photonToPrediction(
  feature: PhotonFeature,
  areaName: string,
): PlacePrediction | null {
  const props = feature.properties;
  const position = feature.geometry?.coordinates;
  if (!props || !position) return null;
  const title = props.name ?? props.street;
  if (!title) return null;
  const street =
    props.street && props.street !== title ? props.street : undefined;
  const town = props.city ?? props.district;
  const address = clean([
    title,
    props.housenumber && street ? `${props.housenumber} ${street}` : street,
    town,
  ]).join(', ');
  return {
    placeId: `photon:${props.osm_type ?? 'x'}${props.osm_id ?? address}`,
    primary: title,
    secondary: clean([street, town]).join(', ') || areaName,
    address,
    lat: position[1],
    lng: position[0],
  };
}

/**
 * Photon geocoding (OpenStreetMap data, different matching from MapTiler). Used as a free
 * fallback. The public server (photon.komoot.io) asks for light use: point `PHOTON_URL` at your
 * own instance if traffic grows.
 */
export class PhotonGeocoder extends GeocodingProvider {
  constructor(private readonly baseUrl: string) {
    super();
  }

  async search(
    query: string,
    { country, area }: PlaceSearchOptions,
  ): Promise<PlacePrediction[]> {
    const url = new URL('/api/', this.baseUrl);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', String(RESULT_LIMIT));
    url.searchParams.set('lang', 'en');
    url.searchParams.set('lat', String(area.center.lat));
    url.searchParams.set('lon', String(area.center.lng));
    url.searchParams.set('bbox', serviceAreaBounds(area, 1).join(','));

    const data = await this.get(url);
    const maxKm = area.radiusKm * SEARCH_RADIUS_FACTOR;
    const predictions: PlacePrediction[] = [];
    for (const feature of data.features ?? []) {
      if (feature.properties?.countrycode?.toLowerCase() !== country) continue;
      const prediction = photonToPrediction(feature, area.name);
      if (prediction && haversineKm(prediction, area.center) <= maxKm) {
        predictions.push(prediction);
      }
    }
    return predictions;
  }

  async reverse(point: Coordinates): Promise<string | null> {
    const url = new URL('/reverse', this.baseUrl);
    url.searchParams.set('lat', String(point.lat));
    url.searchParams.set('lon', String(point.lng));
    url.searchParams.set('lang', 'en');
    const data = await this.get(url);
    const first = data.features?.[0];
    return first ? (photonToPrediction(first, '')?.address ?? null) : null;
  }

  private async get(url: URL): Promise<PhotonResponse> {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Photon answered HTTP ${response.status}`);
    }
    return (await response.json()) as PhotonResponse;
  }
}
