import { Injectable, Logger } from '@nestjs/common';
import { CacheService } from '../../common/cache/cache.service';
import type { Coordinates } from '../../domain';
import { AppSettingsService } from '../app-config/app-settings.service';
import { GeocodingProvider } from './geocoding/geocoding.provider';
import type { Place, PlacePrediction } from './places.types';

export const MIN_QUERY_LENGTH = 2;
const SEARCH_CACHE_TTL_SECONDS = 5 * 60;
const REVERSE_CACHE_TTL_SECONDS = 24 * 60 * 60;

/** "Pinned location (5.0377, 7.9128)": used when no address is known for a point. */
export const pinnedLocation = (point: Coordinates) =>
  `Pinned location (${point.lat.toFixed(4)}, ${point.lng.toFixed(4)})`;

const describe = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/**
 * Address search for the apps, so they never hold a geocoding key. A provider failure never
 * reaches the app: search answers with no results and reverse with a pinned location.
 */
@Injectable()
export class PlacesService {
  private readonly logger = new Logger(PlacesService.name);

  constructor(
    private readonly geocoder: GeocodingProvider,
    private readonly settings: AppSettingsService,
    private readonly cache: CacheService,
  ) {}

  async autocomplete(
    query: string,
    country: string,
  ): Promise<PlacePrediction[]> {
    const q = query.trim().replaceAll(/\s+/g, ' ');
    if (q.length < MIN_QUERY_LENGTH) return [];

    const area = await this.settings.get('serviceArea');
    const { lat, lng } = area.center;
    const key = `places:search:${country}:${lat},${lng},${area.radiusKm}:${q.toLowerCase()}`;
    const cached = await this.cache.get<PlacePrediction[]>(key);
    if (cached) return cached;

    try {
      const predictions = await this.geocoder.search(q, { country, area });
      await this.cache.set(key, predictions, SEARCH_CACHE_TTL_SECONDS);
      return predictions;
    } catch (error) {
      this.logger.warn(`Place search failed: ${describe(error)}`);
      return [];
    }
  }

  async reverse(point: Coordinates): Promise<Place> {
    const address = await this.addressAt(point);
    return {
      address: address ?? pinnedLocation(point),
      lat: point.lat,
      lng: point.lng,
    };
  }

  /** About 1 m precision, so a GPS fix that barely moved reuses the cached address. */
  private async addressAt(point: Coordinates): Promise<string | null> {
    const key = `places:reverse:${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
    const cached = await this.cache.get<string>(key);
    if (cached) return cached;

    try {
      const address = await this.geocoder.reverse(point);
      if (address) {
        await this.cache.set(key, address, REVERSE_CACHE_TTL_SECONDS);
      }
      return address;
    } catch (error) {
      this.logger.warn(`Reverse geocoding failed: ${describe(error)}`);
      return null;
    }
  }
}
