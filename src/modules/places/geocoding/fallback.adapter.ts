import { Logger } from '@nestjs/common';
import type { Coordinates } from '../../../domain';
import type { PlacePrediction, PlaceSearchOptions } from '../places.types';
import { GeocodingProvider } from './geocoding.port';

/** Asks `primary`; if it has nothing (or fails), asks `secondary`. */
export class FallbackGeocoder extends GeocodingProvider {
  private readonly logger = new Logger(FallbackGeocoder.name);

  constructor(
    private readonly primary: GeocodingProvider,
    private readonly secondary: GeocodingProvider,
  ) {
    super();
  }

  async search(
    query: string,
    options: PlaceSearchOptions,
  ): Promise<PlacePrediction[]> {
    const first = await this.attempt(() => this.primary.search(query, options));
    if (first && first.length > 0) return first;
    return (
      (await this.attempt(() => this.secondary.search(query, options))) ??
      first ??
      []
    );
  }

  async reverse(point: Coordinates): Promise<string | null> {
    const first = await this.attempt(() => this.primary.reverse(point));
    if (first) return first;
    return (await this.attempt(() => this.secondary.reverse(point))) ?? null;
  }

  /** `undefined` when the provider failed (logged), so the caller can try the next one. */
  private async attempt<T>(run: () => Promise<T>): Promise<T | undefined> {
    try {
      return await run();
    } catch (error) {
      this.logger.warn(
        `Geocoder failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return undefined;
    }
  }
}
