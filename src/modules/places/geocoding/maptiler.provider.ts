import { haversineKm, serviceAreaBounds } from '../../../common/geo';
import type { Coordinates } from '../../../domain';
import type { PlacePrediction, PlaceSearchOptions } from '../places.types';
import { GeocodingProvider } from './geocoding.provider';

const GEOCODING_URL = 'https://api.maptiler.com/geocoding';
const TIMEOUT_MS = 6000;
const RESULT_LIMIT = 8;
/** Results a little outside the circle (edge of town) are kept; farther ones are dropped. */
const SEARCH_RADIUS_FACTOR = 1.5;

/** The parts of a MapTiler (GeoJSON) feature we use. */
export interface GeocodingFeature {
  id?: string;
  text?: string;
  place_name?: string;
  /** `[lng, lat]` */
  center?: [number, number];
}

interface GeocodingResponse {
  features?: GeocodingFeature[];
}

const withoutCountry = (name: string) => name.replace(/,\s*Nigeria$/i, '');

/** "Abak Road, Uyo, Nigeria" → address "Abak Road, Uyo", primary "Abak Road", secondary "Uyo". */
export function featureToPrediction(
  feature: GeocodingFeature,
  areaName: string,
): PlacePrediction | null {
  if (!feature.center || !feature.place_name) return null;
  const address = withoutCountry(feature.place_name);
  const parts = address.split(',').map((part) => part.trim());
  return {
    placeId: feature.id ?? address,
    primary: feature.text ?? parts[0],
    secondary: parts.slice(1).join(', ') || areaName,
    address,
    lat: feature.center[1],
    lng: feature.center[0],
  };
}

/** MapTiler Geocoding (OpenStreetMap data). Same requests as the app's demo backend. */
export class MapTilerGeocoder extends GeocodingProvider {
  constructor(private readonly apiKey: string) {
    super();
  }

  async search(
    query: string,
    { country, area }: PlaceSearchOptions,
  ): Promise<PlacePrediction[]> {
    const url = this.url(`${encodeURIComponent(query)}.json`);
    url.searchParams.set('country', country);
    url.searchParams.set('limit', String(RESULT_LIMIT));
    url.searchParams.set('proximity', `${area.center.lng},${area.center.lat}`);
    url.searchParams.set('bbox', serviceAreaBounds(area, 1).join(','));

    const data = await this.get(url);
    const maxKm = area.radiusKm * SEARCH_RADIUS_FACTOR;
    const predictions: PlacePrediction[] = [];
    for (const feature of data.features ?? []) {
      const prediction = featureToPrediction(feature, area.name);
      if (prediction && haversineKm(prediction, area.center) <= maxKm) {
        predictions.push(prediction);
      }
    }
    return predictions;
  }

  async reverse(point: Coordinates): Promise<string | null> {
    const data = await this.get(this.url(`${point.lng},${point.lat}.json`));
    const name = data.features?.[0]?.place_name;
    return name ? withoutCountry(name) : null;
  }

  private url(path: string): URL {
    const url = new URL(`${GEOCODING_URL}/${path}`);
    url.searchParams.set('key', this.apiKey);
    url.searchParams.set('language', 'en');
    return url;
  }

  private async get(url: URL): Promise<GeocodingResponse> {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    // The URL holds the API key, so it is never put in the error.
    if (!response.ok) {
      throw new Error(`MapTiler geocoding answered HTTP ${response.status}`);
    }
    return (await response.json()) as GeocodingResponse;
  }
}
