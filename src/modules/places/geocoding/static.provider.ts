import { haversineKm } from '../../../common/geo';
import type { Coordinates } from '../../../domain';
import type { PlacePrediction } from '../places.types';
import { GeocodingProvider } from './geocoding.provider';

interface StaticPlace extends Coordinates {
  placeId: string;
  name: string;
  area: string;
}

/** The app's `MOCK_PLACES`. Coordinates are approximate. */
export const STATIC_PLACES: StaticPlace[] = [
  {
    placeId: 'p_ibom_plaza',
    name: 'Ibom Plaza',
    area: 'Uyo',
    lat: 5.0377,
    lng: 7.9128,
  },
  {
    placeId: 'p_ewet',
    name: 'Ewet Housing Estate',
    area: 'Uyo',
    lat: 5.0291,
    lng: 7.9302,
  },
  {
    placeId: 'p_itam',
    name: 'Itam Market',
    area: 'Itu Road, Uyo',
    lat: 5.0496,
    lng: 7.882,
  },
  {
    placeId: 'p_shelter',
    name: 'Shelter Afrique Estate',
    area: 'Uyo',
    lat: 5.0012,
    lng: 7.8941,
  },
  {
    placeId: 'p_secretariat',
    name: 'Akwa Ibom State Secretariat',
    area: 'Uyo',
    lat: 5.0345,
    lng: 7.9275,
  },
  {
    placeId: 'p_ibom_hall',
    name: 'Ibom Hall',
    area: 'Udo Udoma Avenue, Uyo',
    lat: 5.039,
    lng: 7.91,
  },
  {
    placeId: 'p_abak_road',
    name: 'Abak Road Junction',
    area: 'Uyo',
    lat: 5.023,
    lng: 7.904,
  },
  {
    placeId: 'p_aka_road',
    name: 'Aka Road',
    area: 'Uyo',
    lat: 5.0225,
    lng: 7.9345,
  },
  {
    placeId: 'p_nwaniba',
    name: 'Nwaniba Road',
    area: 'Uyo',
    lat: 5.0135,
    lng: 7.9485,
  },
  {
    placeId: 'p_ikot_ekpene_rd',
    name: 'Ikot Ekpene Road',
    area: 'Uyo',
    lat: 5.0465,
    lng: 7.9425,
  },
  {
    placeId: 'p_oron_road',
    name: 'Oron Road',
    area: 'Uyo',
    lat: 5.0425,
    lng: 7.9305,
  },
  {
    placeId: 'p_uniuyo',
    name: 'University of Uyo (Town Campus)',
    area: 'Uyo',
    lat: 5.0275,
    lng: 7.9235,
  },
  {
    placeId: 'p_stadium',
    name: 'Godswill Akpabio International Stadium',
    area: 'Nsikak Eduok Ave, Uyo',
    lat: 5.0105,
    lng: 7.9195,
  },
  {
    placeId: 'p_tropicana',
    name: 'Ibom Tropicana Entertainment Centre',
    area: 'Uyo',
    lat: 5.0435,
    lng: 7.9165,
  },
  {
    placeId: 'p_ikot_oku',
    name: 'Ikot Oku Ikono',
    area: 'Uyo',
    lat: 5.0605,
    lng: 7.9005,
  },
  {
    placeId: 'p_use_offot',
    name: 'Use Offot',
    area: 'Uyo',
    lat: 5.0655,
    lng: 7.9355,
  },
  // Outside the service area, to demonstrate "We don't deliver here yet".
  {
    placeId: 'p_ikot_ekpene',
    name: 'Ikot Ekpene',
    area: 'Akwa Ibom',
    lat: 5.1833,
    lng: 7.7167,
  },
  {
    placeId: 'p_eket',
    name: 'Eket',
    area: 'Akwa Ibom',
    lat: 4.6477,
    lng: 7.9244,
  },
  {
    placeId: 'p_calabar',
    name: 'Calabar',
    area: 'Cross River',
    lat: 4.9757,
    lng: 8.3417,
  },
];

const RESULT_LIMIT = 8;
/** Within this distance a pin is "at" the place; within the next, it is "near" it. */
const AT_PLACE_KM = 0.6;
const NEAR_PLACE_KM = 6;

/**
 * For development and tests without a MapTiler key: searches the built-in list, exactly like
 * the app's demo backend does offline.
 */
export class StaticGeocoder extends GeocodingProvider {
  search(query: string): Promise<PlacePrediction[]> {
    const q = query.toLowerCase();
    const matches = STATIC_PLACES.filter(
      (place) =>
        place.name.toLowerCase().includes(q) ||
        place.area.toLowerCase().includes(q),
    );
    return Promise.resolve(
      matches.slice(0, RESULT_LIMIT).map((place) => ({
        placeId: place.placeId,
        primary: place.name,
        secondary: place.area,
        address: `${place.name}, ${place.area}`,
        lat: place.lat,
        lng: place.lng,
      })),
    );
  }

  /** Describes the point by the nearest known place, or `null` when none is close. */
  reverse(point: Coordinates): Promise<string | null> {
    let nearest = STATIC_PLACES[0];
    let nearestKm = Infinity;
    for (const place of STATIC_PLACES) {
      const km = haversineKm(point, place);
      if (km < nearestKm) {
        nearest = place;
        nearestKm = km;
      }
    }
    const name = `${nearest.name}, ${nearest.area}`;
    if (nearestKm < AT_PLACE_KM) return Promise.resolve(name);
    if (nearestKm < NEAR_PLACE_KM) return Promise.resolve(`Near ${name}`);
    return Promise.resolve(null);
  }
}
