import type { RaceCategory, RaceCategoryId, RouteStop, StopTheme } from '../types';
import { ROUTE_STOPS, TOUR_BOARDS } from './routes';

/**
 * 20 Iconic USA & Mexico Mega-Hubs featured in Tier 9 (Continental Apex Legends)
 * 60 locations × 8 full-map palette circuits (480) + 20 Apex Hub Boss races = 500 UNIQUE RACES!
 */
export const APEX_HUB_STOP_IDS: readonly string[] = [
  'FL', 'GA', 'NY', 'MA', 'LA',
  'TN', 'IL', 'TX', 'CO', 'AZ',
  'NV', 'CA', 'WA', 'AK', 'HI',
  'MX-NL', 'MX-BC', 'MX-JAL', 'MX-CDMX', 'MX-YUC',
];

const APEX_HUB_SET = new Set<string>(APEX_HUB_STOP_IDS);

export const RACE_CATEGORIES: RaceCategory[] = [
  {
    id: 'sunset_cruiser',
    tier: 1,
    name: 'Sunset Cruiser',
    shortName: 'Sunset',
    emoji: '🌅',
    subtitle: 'Signature local neon color palettes & native biome highways across all 60 USA & Mexico stops',
    badgeColor: '#ff6b35',
    paletteLabel: 'Native Regional Sunset',
    useNativePalette: true,
    palette: {
      skyTop: '#0d0630',
      skyHorizon: '#ff2e93',
      fogColor: '#2a0b4e',
      neonPrimary: '#00f5ff',
      neonSecondary: '#ff2e93',
      roadAccent: '#ffe600',
      sunColor: '#ffd86b',
    },
    speedMult: 1.0,
    cashMult: 1.0,
    distanceMult: 1.0,
    difficultyDelta: 0,
    raceCount: 60,
  },
  {
    id: 'cyber_midnight',
    tier: 2,
    name: 'Cyber Midnight',
    shortName: 'Midnight',
    emoji: '⚡',
    subtitle: 'Deep cobalt midnight skies, electric cyan highway rails & ultraviolet skyline beams',
    badgeColor: '#00e5ff',
    paletteLabel: 'Electric Cobalt & Cyan',
    palette: {
      skyTop: '#03061c',
      skyHorizon: '#183299',
      fogColor: '#091442',
      neonPrimary: '#00f0ff',
      neonSecondary: '#a855f7',
      roadAccent: '#38bdf8',
      sunColor: '#7dd3fc',
    },
    speedMult: 1.04,
    cashMult: 1.2,
    distanceMult: 1.04,
    difficultyDelta: 0,
    raceCount: 60,
  },
  {
    id: 'solar_inferno',
    tier: 3,
    name: 'Solar Inferno',
    shortName: 'Inferno',
    emoji: '🔥',
    subtitle: 'Molten crimson horizons, lava-gold road strips & blazing turbo boost heat',
    badgeColor: '#ff4500',
    paletteLabel: 'Molten Gold & Magma',
    palette: {
      skyTop: '#1c0408',
      skyHorizon: '#ff4500',
      fogColor: '#3a0c12',
      neonPrimary: '#ffb703',
      neonSecondary: '#ff1744',
      roadAccent: '#ff9100',
      sunColor: '#ff7b00',
    },
    speedMult: 1.07,
    cashMult: 1.35,
    distanceMult: 1.07,
    difficultyDelta: 1,
    raceCount: 60,
  },
  {
    id: 'toxic_overdrive',
    tier: 4,
    name: 'Toxic Overdrive',
    shortName: 'Toxic',
    emoji: '🌿',
    subtitle: 'Radioactive matrix emerald skies, acid-lime neon highways & high-payout sidetracks',
    badgeColor: '#39ff14',
    paletteLabel: 'Matrix Emerald & Lime',
    palette: {
      skyTop: '#031710',
      skyHorizon: '#00c853',
      fogColor: '#092e20',
      neonPrimary: '#76ff03',
      neonSecondary: '#00e5ff',
      roadAccent: '#c6ff00',
      sunColor: '#aeea00',
    },
    speedMult: 1.1,
    cashMult: 1.5,
    distanceMult: 1.1,
    difficultyDelta: 1,
    raceCount: 60,
  },
  {
    id: 'arctic_hyperfrost',
    tier: 5,
    name: 'Arctic Hyperfrost',
    shortName: 'Frost',
    emoji: '❄️',
    subtitle: 'Glacial aurora horizons, diamond-ice reflections & ultra-fast frozen freeways',
    badgeColor: '#38e8ff',
    paletteLabel: 'Glacier Ice & Aurora',
    palette: {
      skyTop: '#041428',
      skyHorizon: '#29b6f6',
      fogColor: '#0c2947',
      neonPrimary: '#80f8ff',
      neonSecondary: '#64ffda',
      roadAccent: '#e0f7fa',
      sunColor: '#b2ebf2',
    },
    speedMult: 1.12,
    cashMult: 1.65,
    distanceMult: 1.12,
    difficultyDelta: 1,
    raceCount: 60,
  },
  {
    id: 'vaporwave_dream',
    tier: 6,
    name: 'Vaporwave Dream',
    shortName: 'Vapor',
    emoji: '🌴',
    subtitle: 'Pastel magenta dreamscapes, retro-arcade turquoise skylines & massive trick payouts',
    badgeColor: '#ff6ec7',
    paletteLabel: 'Pastel Magenta & Aqua',
    palette: {
      skyTop: '#1a063b',
      skyHorizon: '#ff6ec7',
      fogColor: '#331059',
      neonPrimary: '#01cdfe',
      neonSecondary: '#ff71ce',
      roadAccent: '#fffb96',
      sunColor: '#ff9a9e',
    },
    speedMult: 1.14,
    cashMult: 1.85,
    distanceMult: 1.14,
    difficultyDelta: 2,
    raceCount: 60,
  },
  {
    id: 'golden_heist',
    tier: 7,
    name: 'Golden Heist',
    shortName: 'Heist',
    emoji: '🏆',
    subtitle: '24K gold luxury vaults, royal obsidian nights & double-stakes rival snatch crews',
    badgeColor: '#ffd700',
    paletteLabel: '24K Gold & Obsidian',
    palette: {
      skyTop: '#140e02',
      skyHorizon: '#e69900',
      fogColor: '#2c1e06',
      neonPrimary: '#ffd700',
      neonSecondary: '#ff2a6d',
      roadAccent: '#ffe57f',
      sunColor: '#ffd54f',
    },
    speedMult: 1.16,
    cashMult: 2.1,
    distanceMult: 1.16,
    difficultyDelta: 2,
    raceCount: 60,
  },
  {
    id: 'quantum_eclipse',
    tier: 8,
    name: 'Quantum Eclipse',
    shortName: 'Eclipse',
    emoji: '🌌',
    subtitle: 'Void indigo blood-moon eclipse, plasma-violet lasers & elite pro-tier rival heat',
    badgeColor: '#d500f9',
    paletteLabel: 'Void Indigo & Plasma',
    palette: {
      skyTop: '#070116',
      skyHorizon: '#9c00e6',
      fogColor: '#1b0536',
      neonPrimary: '#ff007f',
      neonSecondary: '#7c4dff',
      roadAccent: '#ff4081',
      sunColor: '#e040fb',
    },
    speedMult: 1.19,
    cashMult: 2.4,
    distanceMult: 1.18,
    difficultyDelta: 2,
    raceCount: 60,
  },
  {
    id: 'continental_apex',
    tier: 9,
    name: 'Continental Apex',
    shortName: 'Apex',
    emoji: '👑',
    subtitle: '20 Endgame Boss Mega-Runs across iconic USA & Mexico capitals with 3× payouts',
    badgeColor: '#f8fafc',
    paletteLabel: 'Prismatic Platinum Apex',
    palette: {
      skyTop: '#070b1e',
      skyHorizon: '#ff2e93',
      fogColor: '#19133a',
      neonPrimary: '#00f5ff',
      neonSecondary: '#ffd426',
      roadAccent: '#ff2e93',
      sunColor: '#fff0a8',
    },
    speedMult: 1.22,
    cashMult: 3.0,
    distanceMult: 1.24,
    difficultyDelta: 3,
    raceCount: 20,
    apexOnly: true,
  },
];

const CATEGORY_MAP = new Map<RaceCategoryId, RaceCategory>(
  RACE_CATEGORIES.map((c) => [c.id, c])
);

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function clampDifficulty(d: number): 1 | 2 | 3 | 4 | 5 {
  if (d <= 1) return 1;
  if (d === 2) return 2;
  if (d === 3) return 3;
  if (d === 4) return 4;
  return 5;
}

export function makeRaceId(baseStopId: string, categoryId: RaceCategoryId): string {
  // Tier 1 keeps original base stop IDs (e.g. 'FL', 'MX-CDMX') for 100% save compatibility!
  return categoryId === 'sunset_cruiser' ? baseStopId : `${baseStopId}::${categoryId}`;
}

export function getBaseStopId(raceId: string): string {
  const idx = raceId.indexOf('::');
  return idx === -1 ? raceId : raceId.slice(0, idx);
}

export function getCategoryIdFromRaceId(raceId: string): RaceCategoryId {
  const idx = raceId.indexOf('::');
  if (idx === -1) return 'sunset_cruiser';
  const raw = raceId.slice(idx + 2) as RaceCategoryId;
  return CATEGORY_MAP.has(raw) ? raw : 'sunset_cruiser';
}

export function getCategoryById(categoryId: RaceCategoryId): RaceCategory {
  return CATEGORY_MAP.get(categoryId) ?? RACE_CATEGORIES[0];
}

export function isApexHub(baseStopId: string): boolean {
  return APEX_HUB_SET.has(baseStopId);
}

function buildResolvedRace(
  baseStop: RouteStop,
  cat: RaceCategory,
  raceNumber: number
): RouteStop {
  const raceId = makeRaceId(baseStop.id, cat.id);

  // Switch color palette by category while infusing subtle per-location atmosphere (14%)
  // and preserving the location's authentic 3D landmarkStyle scenery!
  const theme: StopTheme = cat.useNativePalette
    ? { ...baseStop.theme }
    : {
        skyTop: mixHex(cat.palette.skyTop, baseStop.theme.skyTop, 0.12),
        skyHorizon: mixHex(cat.palette.skyHorizon, baseStop.theme.skyHorizon, 0.16),
        fogColor: mixHex(cat.palette.fogColor, baseStop.theme.fogColor, 0.14),
        neonPrimary: mixHex(cat.palette.neonPrimary, baseStop.theme.neonPrimary, 0.14),
        neonSecondary: mixHex(cat.palette.neonSecondary, baseStop.theme.neonSecondary, 0.14),
        roadAccent: mixHex(cat.palette.roadAccent, baseStop.theme.roadAccent, 0.16),
        landmarkStyle: baseStop.theme.landmarkStyle,
      };

  const distanceMeters = Math.round((baseStop.distanceMeters * cat.distanceMult) / 10) * 10;
  const rewardCash = Math.round((baseStop.rewardCash * cat.cashMult) / 5) * 5;
  const parTime = Math.max(
    28,
    Math.round(baseStop.parTime * (cat.distanceMult / cat.speedMult))
  );
  const difficulty = clampDifficulty(baseStop.difficulty + cat.difficultyDelta);

  return {
    ...baseStop,
    id: raceId,
    baseStopId: baseStop.id,
    raceNumber,
    categoryId: cat.id,
    categoryName: cat.name,
    categoryEmoji: cat.emoji,
    categoryTier: cat.tier,
    paletteLabel: cat.paletteLabel,
    speedMultiplier: cat.speedMult,
    cashMultiplier: cat.cashMult,
    sunColor: cat.palette.sunColor,
    theme,
    distanceMeters,
    rewardCash,
    parTime,
    difficulty,
    snatchZoneName:
      cat.tier === 1
        ? baseStop.snatchZoneName
        : `${cat.shortName} • ${baseStop.snatchZoneName}`,
  };
}

// Build ALL 500 UNIQUE RACES deterministically (60 × 8 + 20 Apex = 500!)
const _allRaces: RouteStop[] = [];
const _raceById = new Map<string, RouteStop>();
const _racesByStop = new Map<string, RouteStop[]>();
const _racesByCategory = new Map<RaceCategoryId, RouteStop[]>();

let _seq = 1;
for (const cat of RACE_CATEGORIES) {
  const catList: RouteStop[] = [];
  const eligibleStops = cat.apexOnly
    ? ROUTE_STOPS.filter((s) => APEX_HUB_SET.has(s.id))
    : ROUTE_STOPS;

  for (const baseStop of eligibleStops) {
    const race = buildResolvedRace(baseStop, cat, _seq++);
    _allRaces.push(race);
    _raceById.set(race.id, race);
    catList.push(race);

    const stopList = _racesByStop.get(baseStop.id) ?? [];
    stopList.push(race);
    _racesByStop.set(baseStop.id, stopList);
  }
  _racesByCategory.set(cat.id, catList);
}

export const ALL_500_RACES: RouteStop[] = _allRaces;
export const TOTAL_RACE_COUNT: number = ALL_500_RACES.length; // Exactly 500

export function getRaceById(raceId: string): RouteStop {
  return _raceById.get(raceId) ?? ALL_500_RACES[0];
}

export function hasRaceId(raceId: string): boolean {
  return _raceById.has(raceId);
}

export function getRaceForStopAndCategory(
  baseStopId: string,
  categoryId: RaceCategoryId
): RouteStop | null {
  const cleanBase = getBaseStopId(baseStopId);
  const id = makeRaceId(cleanBase, categoryId);
  return _raceById.get(id) ?? null;
}

export function getRacesForStop(baseStopId: string): RouteStop[] {
  return _racesByStop.get(getBaseStopId(baseStopId)) ?? [];
}

export function getRacesForCategory(categoryId: RaceCategoryId): RouteStop[] {
  return _racesByCategory.get(categoryId) ?? [];
}

export function getNextCategory(categoryId: RaceCategoryId): RaceCategory | null {
  const idx = RACE_CATEGORIES.findIndex((c) => c.id === categoryId);
  if (idx === -1 || idx + 1 >= RACE_CATEGORIES.length) return null;
  return RACE_CATEGORIES[idx + 1];
}

/** Step one color-palette tier deeper at the exact same USA/Mexico location */
export function getNextDeeperRaceAtStop(currentRaceId: string): RouteStop | null {
  const baseId = getBaseStopId(currentRaceId);
  const races = getRacesForStop(baseId);
  const idx = races.findIndex((r) => r.id === currentRaceId);
  if (idx === -1 || idx + 1 >= races.length) return null;
  return races[idx + 1];
}

/**
 * Follow the Map Deeper!
 * Advances to the next stop along the active Tour Board within the current category.
 * When you finish the end of a Tour Board, automatically dives deeper into the NEXT color-palette circuit!
 */
export function getNextMapRace(tourId: string, currentRaceId: string): RouteStop | null {
  const baseId = getBaseStopId(currentRaceId);
  const catId = getCategoryIdFromRaceId(currentRaceId);
  const cat = getCategoryById(catId);

  const tour = TOUR_BOARDS.find((t) => t.id === tourId) ?? TOUR_BOARDS[0];
  const stopSequence = cat.apexOnly
    ? APEX_HUB_STOP_IDS
    : tour.stopIds;

  const idx = stopSequence.indexOf(baseId);
  if (idx >= 0 && idx + 1 < stopSequence.length) {
    const nextBase = stopSequence[idx + 1];
    return getRaceForStopAndCategory(nextBase, catId);
  }

  // Reached end of route in this category — follow the map DEEPER into the next palette circuit!
  const nextCat = getNextCategory(catId);
  if (!nextCat) return null;

  const nextStartBase = nextCat.apexOnly
    ? APEX_HUB_STOP_IDS[0]
    : (tour.stopIds[0] ?? 'FL');
  return getRaceForStopAndCategory(nextStartBase, nextCat.id);
}
