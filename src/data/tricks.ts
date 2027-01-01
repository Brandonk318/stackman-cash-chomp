import type { TrickDefinition, TrickDir } from '../types';

export const TRICKS: TrickDefinition[] = [
  // ── FLIP (5 tricks) ───────────────────────────────────────────────────────
  {
    id: 'frontflip',
    name: 'Blaze Frontflip',
    category: 'FLIP',
    sequence: ['U'],
    points: 250,
    duration: 0.62,
    animType: 'frontflip',
    flameBurstColor: '#ff8c00',
    emoteEmoji: '🔥',
    calloutText: 'BLAZE FRONTFLIP!',
  },
  {
    id: 'backflip',
    name: 'Highway Backflip',
    category: 'FLIP',
    sequence: ['D'],
    points: 275,
    duration: 0.65,
    animType: 'backflip',
    flameBurstColor: '#00f5ff',
    emoteEmoji: '⚡',
    calloutText: 'HIGHWAY BACKFLIP!',
  },
  {
    id: 'double_flip',
    name: 'Double Overdrive Flip',
    category: 'FLIP',
    sequence: ['U', 'U'],
    points: 550,
    duration: 0.92,
    animType: 'double_flip',
    flameBurstColor: '#ff2e93',
    emoteEmoji: '💥',
    calloutText: 'DOUBLE OVERDRIVE!',
  },
  {
    id: 'corkscrew',
    name: 'Interstate Corkscrew',
    category: 'FLIP',
    sequence: ['U', 'R'],
    points: 600,
    duration: 0.88,
    animType: 'corkscrew',
    flameBurstColor: '#39ff14',
    emoteEmoji: '🌀',
    calloutText: 'CORKSCREW 540!',
  },
  {
    id: 'superman',
    name: 'Super-Stackman Flight',
    category: 'FLIP',
    sequence: ['U', 'D', 'U'],
    points: 1150,
    duration: 1.15,
    animType: 'superman',
    flameBurstColor: '#ffea00',
    emoteEmoji: '🚀',
    calloutText: 'SUPER-STACKMAN FLIGHT!!',
    triggersSlowMo: true,
  },

  // ── TWIRL (4 tricks) ──────────────────────────────────────────────────────
  {
    id: 'spin360',
    name: 'Neon 360 Twirl',
    category: 'TWIRL',
    sequence: ['L'],
    points: 250,
    duration: 0.58,
    animType: 'spin360',
    flameBurstColor: '#00e5ff',
    emoteEmoji: '✨',
    calloutText: 'NEON 360!',
  },
  {
    id: 'spin720',
    name: 'Turbo 720 Cyclone',
    category: 'TWIRL',
    sequence: ['L', 'L'],
    points: 580,
    duration: 0.86,
    animType: 'spin720',
    flameBurstColor: '#a855f7',
    emoteEmoji: '🌪️',
    calloutText: 'TURBO 720 CYCLONE!',
  },
  {
    id: 'heli_grind',
    name: 'Sign-Board Heli Spin',
    category: 'TWIRL',
    sequence: ['R', 'R'],
    points: 620,
    duration: 0.9,
    animType: 'heli_grind',
    flameBurstColor: '#00ff88',
    emoteEmoji: '🛸',
    calloutText: 'HELI-SIGN SPIN!',
  },
  {
    id: 'vortex1080',
    name: '1080 Flame Vortex',
    category: 'TWIRL',
    sequence: ['L', 'R', 'L'],
    points: 1250,
    duration: 1.2,
    animType: 'vortex1080',
    flameBurstColor: '#ff007f',
    emoteEmoji: '☄️',
    calloutText: '1080 FLAME VORTEX!!',
    triggersSlowMo: true,
  },

  // ── DANCE (4 tricks — instant shortcuts 1–4) ──────────────────────────────
  {
    id: 'moonwalk',
    name: 'Air Moonwalk',
    category: 'DANCE',
    sequence: ['D', 'D'],
    shortcutKey: '1',
    points: 520,
    duration: 0.85,
    animType: 'moonwalk',
    flameBurstColor: '#38bdf8',
    emoteEmoji: '🕺',
    calloutText: 'SKY MOONWALK!',
  },
  {
    id: 'shuffle',
    name: 'Electro Sign Shuffle',
    category: 'DANCE',
    sequence: ['L', 'R'],
    shortcutKey: '2',
    points: 540,
    duration: 0.82,
    animType: 'shuffle',
    flameBurstColor: '#39ff14',
    emoteEmoji: '⚡',
    calloutText: 'ELECTRO SHUFFLE!',
  },
  {
    id: 'salsa',
    name: 'Fiesta Salsa Spin',
    category: 'DANCE',
    sequence: ['D', 'U'],
    shortcutKey: '3',
    points: 560,
    duration: 0.86,
    animType: 'salsa',
    flameBurstColor: '#ff5400',
    emoteEmoji: '💃',
    calloutText: '¡FIESTA SALSA!',
  },
  {
    id: 'windmill',
    name: 'Skyline Windmill',
    category: 'DANCE',
    sequence: ['R', 'D', 'L'],
    shortcutKey: '4',
    points: 1100,
    duration: 1.12,
    animType: 'windmill',
    flameBurstColor: '#ffbe0b',
    emoteEmoji: '🎶',
    calloutText: 'SKYLINE WINDMILL!!',
    triggersSlowMo: true,
  },

  // ── TAUNT (5 tricks — instant shortcuts Q/E/R/F + 3-step finisher) ────────
  {
    id: 'hair_whip',
    name: 'Flame Hair Whip',
    category: 'TAUNT',
    sequence: ['R'],
    shortcutKey: 'q',
    points: 300,
    duration: 0.6,
    animType: 'hair_whip',
    flameBurstColor: '#ff6d00',
    emoteEmoji: '🔥',
    calloutText: 'FLAME HAIR WHIP!',
  },
  {
    id: 'peg_wave',
    name: 'Stackman Royal Wave',
    category: 'TAUNT',
    sequence: ['L', 'D'],
    shortcutKey: 'e',
    points: 480,
    duration: 0.78,
    animType: 'peg_wave',
    flameBurstColor: '#ffea00',
    emoteEmoji: '👋',
    calloutText: 'SEE YA LATER!',
  },
  {
    id: 'finger_guns',
    name: 'Neon Finger Guns',
    category: 'TAUNT',
    sequence: ['R', 'U'],
    shortcutKey: 'r',
    points: 520,
    duration: 0.8,
    animType: 'finger_guns',
    flameBurstColor: '#00f5ff',
    emoteEmoji: '👉',
    calloutText: 'PEW PEW STYLE!',
  },
  {
    id: 'dab_kick',
    name: 'Turbo Dab Kick',
    category: 'TAUNT',
    sequence: ['U', 'L'],
    shortcutKey: 'f',
    points: 560,
    duration: 0.82,
    animType: 'dab_kick',
    flameBurstColor: '#ff00aa',
    emoteEmoji: '😎',
    calloutText: 'TURBO DAB KICK!',
  },
  {
    id: 'crown_flex',
    name: 'Continental Crown Flex',
    category: 'TAUNT',
    sequence: ['R', 'L', 'R'],
    points: 1300,
    duration: 1.18,
    animType: 'crown_flex',
    flameBurstColor: '#ffd700',
    emoteEmoji: '👑',
    calloutText: 'CROWN FLEX LEGEND!!',
    triggersSlowMo: true,
  },
];

const TRICK_BY_ID = new Map<string, TrickDefinition>(TRICKS.map((t) => [t.id, t]));
const TRICK_BY_SHORTCUT = new Map<string, TrickDefinition>();
for (const trick of TRICKS) {
  if (trick.shortcutKey) {
    TRICK_BY_SHORTCUT.set(trick.shortcutKey.toLowerCase(), trick);
  }
}

export function findExactTrick(seq: TrickDir[]): TrickDefinition | null {
  if (seq.length === 0) return null;
  for (const trick of TRICKS) {
    if (trick.sequence.length !== seq.length) continue;
    let match = true;
    for (let i = 0; i < seq.length; i++) {
      if (trick.sequence[i] !== seq[i]) {
        match = false;
        break;
      }
    }
    if (match) return trick;
  }
  return null;
}

export function hasLongerPrefix(seq: TrickDir[]): boolean {
  if (seq.length === 0) return false;
  for (const trick of TRICKS) {
    if (trick.sequence.length <= seq.length) continue;
    let match = true;
    for (let i = 0; i < seq.length; i++) {
      if (trick.sequence[i] !== seq[i]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

export function getTrickByShortcut(key: string): TrickDefinition | null {
  return TRICK_BY_SHORTCUT.get(key.toLowerCase()) ?? null;
}

export function getTrickById(id: string): TrickDefinition | undefined {
  return TRICK_BY_ID.get(id);
}
