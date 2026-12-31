import type { Coordinates } from '../../../domain';
import type { PlacePrediction, PlaceSearchOptions } from '../places.types';

/**
 * Address search and reverse geocoding. Only the places module talks to a map provider.
 * Methods throw when the provider fails; `PlacesService` turns that into an empty answer.
 */
export abstract class GeocodingProvider {
  abstract search(
    query: string,
    options: PlaceSearchOptions,
  ): Promise<PlacePrediction[]>;

  /** The address at a point, or `null` when the provider has none. */
  abstract reverse(point: Coordinates): Promise<string | null>;
}
