/**
 * Starter landmarks for Uyo. Used once by the CreateLandmarks migration.
 *
 * Coordinates here come from OpenStreetMap and are NOT yet verified on site (`verifiedAt` stays
 * empty). Check each one on a satellite map or at the gate, then set `verified_at`. Add more
 * landmarks in the database, not here: see docs/modules/03-places.md.
 */
export interface LandmarkSeed {
  name: string;
  aliases: string[];
  address: string;
  lat: number;
  lng: number;
  category: string;
  notes: string;
}

export const LANDMARK_SEED: LandmarkSeed[] = [
  {
    name: 'University of Uyo (Town Campus)',
    aliases: [
      'uniuyo',
      'uni uyo',
      'university of uyo town campus',
      'uniuyo town campus',
    ],
    address: 'University of Uyo, Town Campus, Uniuyo Main Road, Uyo',
    lat: 5.0409241,
    lng: 7.9244262,
    category: 'education',
    notes: 'From OpenStreetMap. Verify the entrance on site.',
  },
  {
    name: 'University of Uyo (Ikpa Road)',
    aliases: ['uniuyo ikpa road', 'uni uyo ikpa road'],
    address: 'University of Uyo, Ikpa Road, Uyo',
    lat: 5.0413438,
    lng: 7.9200252,
    category: 'education',
    notes: 'From OpenStreetMap. Verify the entrance on site.',
  },
  {
    name: 'University of Uyo (Permanent Site)',
    aliases: [
      'uniuyo permanent site',
      'uni uyo permanent site',
      'university of uyo road',
    ],
    address: 'University of Uyo, University of Uyo Road, Uyo',
    lat: 5.0377867,
    lng: 7.9783294,
    category: 'education',
    notes: 'From OpenStreetMap. Verify the entrance on site.',
  },
  {
    name: 'Akwa Ibom State Secretariat',
    aliases: [
      'state secretariat',
      'idongesit nkanga secretariat',
      'secretariat',
    ],
    address: 'Akwa Ibom State Secretariat, Abak Road, Uyo',
    lat: 5.023092,
    lng: 7.9037729,
    category: 'government',
    notes:
      'From OpenStreetMap (Idongesit Nkanga Secretariat). Verify the entrance on site.',
  },
];

const APPROX = (what: string) =>
  `Approximate coordinates (from the app's earlier demo list, ${what}). NOT verified: check the entrance on site, then set verified_at.`;

/**
 * More well-known Uyo places, added by the AddMoreLandmarks migration. OpenStreetMap does not have
 * these, so the coordinates are approximate: verify each one before relying on it.
 */
export const MORE_LANDMARK_SEED: LandmarkSeed[] = [
  {
    name: 'Ibom Tropicana Entertainment Centre',
    aliases: ['ibom tropicana', 'tropicana', 'tropicana uyo'],
    address: 'Ibom Tropicana Entertainment Centre, Uyo',
    lat: 5.0435,
    lng: 7.9165,
    category: 'entertainment',
    notes: APPROX('centre point'),
  },
  {
    name: 'Godswill Akpabio International Stadium',
    aliases: [
      'akpabio stadium',
      'godswill akpabio stadium',
      'uyo stadium',
      'ibom stadium',
    ],
    address: 'Godswill Akpabio International Stadium, Nsikak Eduok Avenue, Uyo',
    lat: 5.0105,
    lng: 7.9195,
    category: 'sports',
    notes: APPROX('centre point'),
  },
  {
    name: 'Ibom Hall',
    aliases: ['ibom hall uyo'],
    address: 'Ibom Hall, Udo Udoma Avenue, Uyo',
    lat: 5.039,
    lng: 7.91,
    category: 'event',
    notes: APPROX('centre point'),
  },
  {
    name: 'Itam Market',
    aliases: ['itam', 'itam main market'],
    address: 'Itam Market, Itu Road, Uyo',
    lat: 5.0496,
    lng: 7.882,
    category: 'market',
    notes: APPROX('centre point'),
  },
  {
    name: 'Ewet Housing Estate',
    aliases: ['ewet estate', 'ewet'],
    address: 'Ewet Housing Estate, Uyo',
    lat: 5.0291,
    lng: 7.9302,
    category: 'estate',
    notes: `${APPROX('centre point')} OpenStreetMap places "Ewet street" about 1 km away: check which is right.`,
  },
  {
    name: 'Shelter Afrique Estate',
    aliases: ['shelter afrique', 'shelter estate'],
    address: 'Shelter Afrique Estate, Uyo',
    lat: 5.0012,
    lng: 7.8941,
    category: 'estate',
    notes: APPROX('centre point'),
  },
  {
    name: 'Use Offot',
    aliases: ['use offot uyo', 'offot'],
    address: 'Use Offot, Uyo',
    lat: 5.0655,
    lng: 7.9355,
    category: 'area',
    notes: APPROX('centre point'),
  },
  {
    name: 'Ikot Oku Ikono',
    aliases: ['ikot oku'],
    address: 'Ikot Oku Ikono, Uyo',
    lat: 5.0605,
    lng: 7.9005,
    category: 'area',
    notes: APPROX('centre point'),
  },
];
