import type { Coordinates } from '../../domain';
import type { ServiceArea } from '../app-config/app-config.types';

/** The app's `PlacePrediction`: one search result, with coordinates already resolved. */
export interface PlacePrediction {
  placeId: string;
  /** "Ibom Plaza" */
  primary: string;
  /** "Uyo" */
  secondary: string;
  /** "Ibom Plaza, Uyo" */
  address: string;
  lat: number;
  lng: number;
}

/** The app's `Place`: an address and where it is. */
export interface Place extends Coordinates {
  address: string;
}

export interface PlaceSearchOptions {
  /** ISO 3166-1 alpha-2, lowercase ("ng"). */
  country: string;
  /** Results are biased to (and, with MapTiler, limited to) this area. */
  area: ServiceArea;
}
