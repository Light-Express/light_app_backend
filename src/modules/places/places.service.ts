import { Injectable, Logger } from '@nestjs/common';
import { CacheService } from '../../common/cache/cache.service';
import { haversineKm } from '../../common/geo';
import type { Coordinates } from '../../domain';
import type { ServiceArea } from '../app-config/app-config.types';
import { AppSettingsService } from '../app-config/app-settings.service';
import { GeocodingProvider } from './geocoding/geocoding.port';
import { LandmarksService } from './landmarks/landmarks.service';
import type { Place, PlacePrediction } from './places.types';

export const MIN_QUERY_LENGTH = 2;
const MAX_RESULTS = 8;
const LANDMARK_LIST_LIMIT = 200;
/** A map result this close to a landmark is the same place: keep only the landmark. */
const DUPLICATE_KM = 0.1;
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
    private readonly landmarks: LandmarksService,
  ) {}

  async autocomplete(
    query: string,
    country: string,
  ): Promise<PlacePrediction[]> {
    const q = query.trim().replaceAll(/\s+/g, ' ');
    if (q.length < MIN_QUERY_LENGTH) return [];

    const area = await this.settings.get('serviceArea');
    const { lat, lng } = area.center;
    // Our own landmarks go first and are never cached here: edits show up at once (the list
    // itself is cached for a minute). Map providers fill the rest.
    const curated = await this.curated(q, area);
    const mapped = await this.mapped(q, country, area, lat, lng);
    const extra = mapped.filter(
      (place) => !curated.some((c) => haversineKm(c, place) < DUPLICATE_KM),
    );
    return [...curated, ...extra].slice(0, MAX_RESULTS);
  }

  private async curated(
    q: string,
    area: ServiceArea,
  ): Promise<PlacePrediction[]> {
    try {
      return await this.landmarks.search(q, area, MAX_RESULTS);
    } catch (error) {
      this.logger.warn(`Landmark search failed: ${describe(error)}`);
      return [];
    }
  }

  private async mapped(
    q: string,
    country: string,
    area: ServiceArea,
    lat: number,
    lng: number,
  ): Promise<PlacePrediction[]> {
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

  /** The curated landmarks, for browsing when a search finds nothing. Never an error. */
  async listLandmarks(): Promise<PlacePrediction[]> {
    try {
      return await this.landmarks.list(
        await this.settings.get('serviceArea'),
        LANDMARK_LIST_LIMIT,
      );
    } catch (error) {
      this.logger.warn(`Landmark list failed: ${describe(error)}`);
      return [];
    }
  }

  async reverse(point: Coordinates): Promise<Place> {
    // A pin at a known landmark is named after it. Checked before the cache, so edits apply.
    const landmark = await this.landmarkAt(point);
    const address = landmark ?? (await this.addressAt(point));
    return {
      address: address ?? pinnedLocation(point),
      lat: point.lat,
      lng: point.lng,
    };
  }

  private async landmarkAt(point: Coordinates): Promise<string | null> {
    try {
      return await this.landmarks.addressAt(point);
    } catch (error) {
      this.logger.warn(`Landmark lookup failed: ${describe(error)}`);
      return null;
    }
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
