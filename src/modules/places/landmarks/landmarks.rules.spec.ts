import {
  LANDMARK_SEED,
  MORE_LANDMARK_SEED,
} from '../../../database/seeds/landmarks.seed';
import { isInServiceArea } from '../../../common/geo';
import {
  landmarkNear,
  listLandmarks,
  matchLandmarks,
  normalize,
  type LandmarkRecord,
} from './landmarks.rules';

const area = { center: { lat: 5.0377, lng: 7.9128 }, radiusKm: 15 };

const record = (
  id: string,
  name: string,
  aliases: string[],
  lat = 5.04,
  lng = 7.92,
): LandmarkRecord => ({ id, name, aliases, address: `${name}, Uyo`, lat, lng });

const uniuyo = record(
  '1',
  'University of Uyo (Town Campus)',
  ['uniuyo', 'uni uyo'],
  5.0409,
  7.9244,
);
const plaza = record('2', 'Ibom Plaza', []);
const eket = record('3', 'Eket Market', [], 4.6477, 7.9244); // outside Uyo

describe('normalize', () => {
  it('ignores case, accents and punctuation', () => {
    expect(normalize('  Uni-Uyo (Town)  ')).toBe('uni uyo town');
    expect(normalize('Café')).toBe('cafe');
  });
});

describe('matchLandmarks', () => {
  const all = [plaza, uniuyo, eket];

  it('finds a landmark by its name, an alias or a word in it', () => {
    expect(matchLandmarks(all, 'ibom', area, 8)).toEqual([plaza]);
    expect(matchLandmarks(all, 'UniUyo', area, 8)).toEqual([uniuyo]);
    expect(matchLandmarks(all, 'town campus', area, 8)).toEqual([uniuyo]);
    expect(matchLandmarks(all, 'uni  uyo', area, 8)).toEqual([uniuyo]);
  });

  it('ranks an exact or prefix match above a loose one', () => {
    const other = record('4', 'Ibom Plaza Annex Car Park', []);
    expect(matchLandmarks([other, plaza], 'ibom plaza', area, 8)).toEqual([
      plaza,
      other,
    ]);
  });

  it('never returns landmarks outside the service area', () => {
    expect(matchLandmarks(all, 'eket', area, 8)).toEqual([]);
  });

  it('needs at least two characters and respects the limit', () => {
    expect(matchLandmarks(all, 'i', area, 8)).toEqual([]);
    expect(matchLandmarks([plaza, uniuyo], 'u', area, 8)).toEqual([]);
    expect(matchLandmarks([plaza, uniuyo], 'ib', area, 1)).toEqual([plaza]);
  });
});

describe('landmarkNear', () => {
  it('returns the nearest landmark within range, else null', () => {
    expect(
      landmarkNear([plaza, uniuyo], { lat: 5.04005, lng: 7.92005 }, 0.08),
    ).toBe(plaza);
    expect(landmarkNear([plaza], { lat: 5.1, lng: 7.9 }, 0.08)).toBeNull();
  });
});

describe('listLandmarks', () => {
  it('lists only landmarks inside the area, A to Z, up to the limit', () => {
    const list = listLandmarks([uniuyo, eket, plaza], area, 8);
    expect(list.map((l) => l.name)).toEqual([
      'Ibom Plaza',
      'University of Uyo (Town Campus)',
    ]);
    expect(listLandmarks([uniuyo, plaza], area, 1)).toEqual([plaza]);
  });
});

describe('the seeded landmarks', () => {
  it.each([...LANDMARK_SEED, ...MORE_LANDMARK_SEED])(
    '$name has real Uyo coordinates (lat before lng)',
    (seed) => {
      // Uyo is at latitude ~5 and longitude ~8: a swapped pair would be far outside the area.
      expect(seed.lat).toBeGreaterThan(4);
      expect(seed.lat).toBeLessThan(6);
      expect(seed.lng).toBeGreaterThan(7);
      expect(seed.lng).toBeLessThan(9);
      expect(isInServiceArea(seed, area)).toBe(true);
    },
  );
});
