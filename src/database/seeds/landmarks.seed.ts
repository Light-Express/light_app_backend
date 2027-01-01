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

/**
 * Uyo landmarks added in the 2027 batch (migration SeedUyoLandmarks). Coordinates are from
 * published GIS/GPS sources, not yet checked on site.
 */
export const UYO_LANDMARK_SEED: LandmarkSeed[] = [
  {
    name: 'Ibom Plaza',
    aliases: ['uyo plaza', 'ibom connection'],
    address: 'Ibom Plaza, 40 Abak Road, Uyo',
    lat: 5.03425,
    lng: 7.92702,
    category: 'public_landmark',
    notes: 'Source: Published GPS. Not verified on site.',
  },
  {
    name: 'Ibom Plaza Roundabout',
    aliases: ['ibom plaza junction'],
    address: 'Ibom Plaza Roundabout, Central Uyo',
    lat: 5.034705,
    lng: 7.928087,
    category: 'roundabout',
    notes: 'Source: Published coordinates. Not verified on site.',
  },
  {
    name: 'Tropicana Mall',
    aliases: ['ibom tropicana mall'],
    address: 'Tropicana Mall, Udo Udoma Avenue, Uyo',
    lat: 4.99795,
    lng: 7.940577,
    category: 'shopping_mall',
    notes: 'Source: Shared coordinate with the complex. Not verified on site.',
  },
  {
    name: 'Uyo Township Stadium',
    aliases: ['township stadium'],
    address: 'Uyo Township Stadium, Uyo',
    lat: 5.018627,
    lng: 7.925715,
    category: 'stadium',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Unity Park',
    aliases: ['unity park uyo'],
    address: 'Unity Park, Udo Udoma Avenue, Uyo',
    lat: 5.00813,
    lng: 7.92656,
    category: 'park',
    notes: 'Source: Published GPS. Not verified on site.',
  },
  {
    name: 'University of Uyo Main Campus',
    aliases: ['uniuyo main campus', 'uni uyo main campus'],
    address: 'University of Uyo Main Campus, Nwaniba Road, Uyo',
    lat: 5.02802,
    lng: 7.961997,
    category: 'university',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'University of Uyo Library and Pavilion',
    aliases: ['uniuyo library', 'uniuyo pavilion'],
    address: 'University of Uyo Library and Pavilion, Uyo',
    lat: 5.037917,
    lng: 7.925227,
    category: 'university_facility',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'University of Uyo Teaching Hospital',
    aliases: ['uuth', 'uyo teaching hospital'],
    address: 'University of Uyo Teaching Hospital, Abak Road, Uyo',
    lat: 5.011442,
    lng: 7.860739,
    category: 'hospital',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Government House Uyo',
    aliases: ['government house', 'akwa ibom government house'],
    address: 'Government House, Wellington Bassey Way, Uyo',
    lat: 5.041692,
    lng: 7.944676,
    category: 'government',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Akwa Ibom State House of Assembly',
    aliases: ['house of assembly', 'state assembly'],
    address: 'Akwa Ibom State House of Assembly, Uyo',
    lat: 5.004765,
    lng: 7.931483,
    category: 'government',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Akwa Ibom Water Company',
    aliases: ['water company'],
    address: 'Akwa Ibom Water Company, Uyo',
    lat: 5.033463,
    lng: 7.938739,
    category: 'utility',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Unity International Market',
    aliases: ['unity market'],
    address: 'Unity International Market, Uyo',
    lat: 5.030243,
    lng: 7.929487,
    category: 'market',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Akpan Andem Market',
    aliases: ['akpan andem'],
    address: 'Akpan Andem Market, Akpan Andem, Uyo',
    lat: 5.026909,
    lng: 7.931691,
    category: 'market',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Timba Market',
    aliases: ['timba'],
    address: 'Timba Market, Uyo',
    lat: 5.025125,
    lng: 7.94191,
    category: 'market',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Annex Market',
    aliases: ['annex'],
    address: 'Annex Market, Uyo',
    lat: 5.043205,
    lng: 7.922188,
    category: 'market',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Uraifia Market',
    aliases: ['uraifia'],
    address: 'Uraifia Market, Uyo',
    lat: 5.045097,
    lng: 7.902952,
    category: 'market',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'E-Library Uyo',
    aliases: ['e library', 'elibrary uyo'],
    address: 'E-Library, Uyo',
    lat: 5.025552,
    lng: 7.930996,
    category: 'library',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Uyo High School',
    aliases: [],
    address: 'Uyo High School, Uyo',
    lat: 5.016698,
    lng: 7.935011,
    category: 'school',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Adiaha Obong Secondary School',
    aliases: [],
    address: 'Adiaha Obong Secondary School, Uyo',
    lat: 5.023183,
    lng: 7.949896,
    category: 'school',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Aka Offot Secondary School',
    aliases: [],
    address: 'Aka Offot Secondary School, Aka Offot, Uyo',
    lat: 4.995394,
    lng: 7.911295,
    category: 'school',
    notes: 'Source: Published GIS. Not verified on site.',
  },
  {
    name: 'Green Field Playground',
    aliases: ['greenfield playground'],
    address: 'Green Field Playground, Dominic Utuk Avenue, Uyo',
    lat: 5.03402,
    lng: 7.93393,
    category: 'park',
    notes: 'Source: Published GPS. Not verified on site.',
  },
  {
    name: 'Ibom Icon Hotel and Golf Resort',
    aliases: ['ibom icon hotel', 'ibom icon', 'ibom golf resort'],
    address: 'Ibom Icon Hotel and Golf Resort, Nwaniba Road, Uyo',
    lat: 5.0389,
    lng: 7.88493,
    category: 'hotel',
    notes: 'Source: Published GPS. Not verified on site.',
  },
  {
    name: 'Federal Secretariat Uyo',
    aliases: [
      'federal secretariat',
      'federal secretariat complex',
      'federal secretariat abak road',
    ],
    address: 'Federal Secretariat, Abak Road, Uyo, Akwa Ibom State, Nigeria',
    lat: 5.04365,
    lng: 7.8872,
    category: 'federal_government',
    notes: 'Source: Published GPS. Not verified on site.',
  },
];

/** Existing landmarks whose coordinates changed in that batch. Matched by name. */
export const UYO_LANDMARK_UPDATES: {
  name: string;
  lat: number;
  lng: number;
  previousLat: number;
  previousLng: number;
  note: string;
}[] = [
  {
    name: 'Ibom Tropicana Entertainment Centre',
    lat: 4.99795,
    lng: 7.940577,
    previousLat: 5.0435,
    previousLng: 7.9165,
    note: 'Coordinates updated from published GIS.',
  },
  {
    name: 'Godswill Akpabio International Stadium',
    lat: 5.00627,
    lng: 7.88492,
    previousLat: 5.0105,
    previousLng: 7.9195,
    note: 'Coordinates updated from published GPS.',
  },
  {
    name: 'University of Uyo (Town Campus)',
    lat: 5.037917,
    lng: 7.925227,
    previousLat: 5.0409241,
    previousLng: 7.9244262,
    note: 'Coordinates updated from published GIS.',
  },
  {
    name: 'Itam Market',
    lat: 5.045181,
    lng: 7.897499,
    previousLat: 5.0496,
    previousLng: 7.882,
    note: 'Coordinates updated from published GIS.',
  },
];

/** The State Secretariat is renamed and moved to its OpenStreetMap-verified position. */
export const SECRETARIAT_RENAME = {
  from: 'Akwa Ibom State Secretariat',
  to: 'Idongesit Nkanga Secretariat',
  aliases: [
    'akwa ibom state secretariat',
    'state secretariat',
    'state secretariat complex',
    'idongesit nkanga secretariat',
    'secretariat',
  ],
  lat: 5.02309,
  lng: 7.90377,
  previousLat: 5.023092,
  previousLng: 7.9037729,
};
