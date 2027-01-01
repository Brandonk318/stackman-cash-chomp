export type Country = 'USA' | 'MEXICO';

export type RegionName =
  | 'East Coast'
  | 'South'
  | 'Midwest'
  | 'Mountain'
  | 'West Coast'
  | 'Pacific & Arctic'
  | 'Mexico';

export type LandmarkStyle =
  | 'skyscrapers'
  | 'desert_mesa'
  | 'palm_beach'
  | 'pine_mountains'
  | 'neon_bridge'
  | 'aztec_plaza'
  | 'snow_peaks'
  | 'bayou'
  | 'canyon'
  | 'plains_neon'
  | 'volcano_island'
  | 'red_rock_arches'
  | 'historic_monument'
  | 'coastal_lighthouse';

export type RaceCategoryId =
  | 'sunset_cruiser'
  | 'cyber_midnight'
  | 'solar_inferno'
  | 'toxic_overdrive'
  | 'arctic_hyperfrost'
  | 'vaporwave_dream'
  | 'golden_heist'
  | 'quantum_eclipse'
  | 'continental_apex';

export interface RaceCategory {
  id: RaceCategoryId;
  tier: number; // 1..9
  name: string;
  shortName: string;
  emoji: string;
  subtitle: string;
  badgeColor: string;
  paletteLabel: string;
  useNativePalette?: boolean;
  palette: {
    skyTop: string;
    skyHorizon: string;
    fogColor: string;
    neonPrimary: string;
    neonSecondary: string;
    roadAccent: string;
    sunColor: string;
  };
  speedMult: number;
  cashMult: number;
  distanceMult: number;
  difficultyDelta: number;
  raceCount: number;
  apexOnly?: boolean;
}

export interface StopTheme {
  skyTop: string;
  skyHorizon: string;
  fogColor: string;
  neonPrimary: string;
  neonSecondary: string;
  roadAccent: string;
  landmarkStyle: LandmarkStyle;
}

export interface RouteStop {
  id: string;
  code: string;
  name: string;
  city: string;
  country: Country;
  region: RegionName;
  highway: string;
  mapPos: { x: number; y: number }; // 0..1000 x, 0..700 y for SVG Neon Google Maps
  theme: StopTheme;
  distanceMeters: number;
  snatchZoneName: string;
  relicName: string;
  rewardCash: number;
  parTime: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  neighbors: string[];
  tourOrder: number;
  // 500-Race Categorized Circuit Metadata (populated for all 500 races)
  baseStopId?: string;
  raceNumber?: number; // 1..500
  categoryId?: RaceCategoryId;
  categoryName?: string;
  categoryEmoji?: string;
  categoryTier?: number; // 1..9
  paletteLabel?: string;
  speedMultiplier?: number;
  cashMultiplier?: number;
  sunColor?: string;
}

export interface TourBoard {
  id: string;
  name: string;
  subtitle: string;
  badgeColor: string;
  stopIds: string[];
  bonusCash: number;
}

export type SignShape =
  | 'highway_rect'
  | 'octagon'
  | 'triangle'
  | 'shield'
  | 'diamond'
  | 'vertical_rect'
  | 'wide_banner'
  | 'circle';

export interface TrafficSignBoard {
  id: string;
  name: string;
  subtitle: string;
  country: 'USA' | 'MEXICO' | 'BORDER';
  shape: SignShape;
  bgColor: string;
  borderColor: string;
  textColor: string;
  accentColor: string;
  neonGlow: string;
  headerText: string;
  mainText: string;
  subText: string;
  symbol?: 'arrow_right' | 'arrow_left' | 'arrow_up' | 'yield' | 'route66' | 'interstate' | 'curve' | 'pegman' | 'railroad' | 'no_uturn' | 'topes' | 'exit_tab' | 'star';
  price: number;
  stats: {
    speed: number;      // 1..10
    air: number;        // 1..10
    magnet: number;     // 1..10
    trickBonus: number; // 1..10
  };
  rarity: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
}

export interface HairStyleItem {
  id: string;
  name: string;
  subtitle: string;
  isFlaming: boolean;
  flamePalette?: [string, string, string]; // core, mid, tip
  solidColor?: string;
  shape: 'flames' | 'mohawk' | 'dreads' | 'spiky' | 'pompadour' | 'ponytail' | 'halo';
  price: number;
}

export interface ShadeItem {
  id: string;
  name: string;
  style: 'aviator' | 'visor' | 'wrap' | 'heart' | 'shutter' | 'goggles' | 'star' | 'hud' | 'wayfarer' | 'none';
  frameColor: string;
  lensColor: string;
  glowColor: string;
  price: number;
}

export interface JacketItem {
  id: string;
  name: string;
  style: 'bomber' | 'moto' | 'trench' | 'varsity' | 'poncho' | 'vest' | 'hoodie' | 'racing' | 'blazer' | 'classic';
  primaryColor: string;
  secondaryColor: string;
  trimGlow: string;
  price: number;
}

export interface BodyColorItem {
  id: string;
  name: string;
  color: string;
  emissive: string;
  metalness: number;
  roughness: number;
  price: number;
}

export interface CrewPreset {
  id: string;
  name: string;
  title: string;
  bio: string;
  tagline: string;
  price: number;
  equipped: EquippedGear;
}

export type CharacterBodyType = 'classic' | 'bubble' | 'stickman' | 'mech';

export interface EquippedGear {
  crewId: string;
  bodyColorId: string;
  hairId: string;
  shadesId: string;
  jacketId: string;
  boardId: string;
  bodyType?: CharacterBodyType;
  customSuitColor?: string;
  customBodyColor?: string;
}

export type TrickDir = 'U' | 'D' | 'L' | 'R';
export type TrickCategory = 'FLIP' | 'TWIRL' | 'DANCE' | 'TAUNT';

export type TrickAnimType =
  | 'frontflip'
  | 'backflip'
  | 'double_flip'
  | 'corkscrew'
  | 'superman'
  | 'spin360'
  | 'spin720'
  | 'vortex1080'
  | 'heli_grind'
  | 'moonwalk'
  | 'windmill'
  | 'shuffle'
  | 'salsa'
  | 'hair_whip'
  | 'peg_wave'
  | 'finger_guns'
  | 'dab_kick'
  | 'crown_flex';

export interface TrickDefinition {
  id: string;
  name: string;
  category: TrickCategory;
  sequence: TrickDir[];
  shortcutKey?: string;
  points: number;
  duration: number;
  animType: TrickAnimType;
  flameBurstColor: string;
  emoteEmoji: string;
  calloutText: string;
  triggersSlowMo?: boolean;
}

export interface StopRecord {
  stopId: string;
  completed: boolean;
  bestScore: number;
  bestTime: number;
  bestPlace: number;
  relicSnatched: boolean;
  stars: 0 | 1 | 2 | 3;
}

export type TrackItemType = 'shock_sign' | 'traffic_cone' | 'oil_slick';
export type SpecialBoardType = 'normal' | 'jet' | 'glide' | 'speed';
export type ChaserType = 'police' | 'dog' | 'dragon';

export interface HeldTrackItem {
  type: TrackItemType;
  name: string;
  emoji: string;
  action: 'THROW' | 'DROP';
}

export interface ReplayFrame {
  t: number;
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  rz: number;
  boardTilt: number;
  boardActive: boolean;
  speed: number;
  airborne: boolean;
  animType:
    | TrickAnimType
    | 'run'
    | 'surf'
    | 'crouch'
    | 'roll'
    | 'slide_front'
    | 'slide_back'
    | 'board_deploy'
    | 'win_dance'
    | 'bail';
  animProgress: number;
  flameBoost: number;
  inSnatchZone: boolean;
  isHighlight: boolean;
  rivals: Array<{ x: number; y: number; z: number; hasBag: boolean }>;
  callout?: string;
}

export interface SavedReplay {
  id: string;
  stopId: string;
  stopName: string;
  score: number;
  place: number;
  timestamp: number;
  equipped: EquippedGear;
  frames: ReplayFrame[];
  highlightTime: number;
}

export interface RunResult {
  stop: RouteStop;
  place: number; // 1..4
  totalRacers: number;
  timeSeconds: number;
  score: number;
  cashEarned: number;
  tricksLanded: number;
  bestCombo: number;
  lootSnatched: number;
  rivalsSnatched: number;
  relicSnatched: boolean;
  rank: 'S+' | 'S' | 'A' | 'B' | 'C';
  stars: 1 | 2 | 3;
  replay: SavedReplay;
}

export interface HudSnapshot {
  phase: 'countdown' | 'racing' | 'snatch_zone' | 'continue_prompt' | 'win_slowmo' | 'finished' | 'replay';
  countdownValue: number;
  stop: RouteStop;
  progress: number; // 0..1
  distanceLeft: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  nextCheckpointName: string;
  speedKmh: number;
  place: number;
  totalRacers: number;
  score: number;
  cash: number;
  elapsed: number;
  airborne: boolean;
  airTime: number;
  boardActive: boolean;
  specialBoardType: SpecialBoardType;
  boardsCollected: number;
  boardTimeLeft: number;
  boardMaxTime: number;
  boardShieldReady: boolean;
  heldItem: HeldTrackItem | null;
  chaserActive: ChaserType | null;
  stumbleWindowLeft: number;
  continueSecondsLeft: number;
  continueReason: string;
  multiplayerRoomCode?: string | null;
  multiplayerPeerCount?: number;
  rabidFanAlert: string | null;
  comboCount: number;
  comboPoints: number;
  comboBuffer: TrickDir[];
  activeTrick: TrickDefinition | null;
  lastCallout: { text: string; emoji: string; color: string; id: number } | null;
  inSnatchZone: boolean;
  inBonusSidetrack: boolean;
  courseZoneName: string;
  coinStreak: number;
  snatchLootCount: number;
  rivalsSnatched: number;
  relicSnatched: boolean;
  nearbyRivalSnatchable: boolean;
  boostMeter: number; // 0..100
  slowMoActive: boolean;
  gpsBanner: string;
  replayState?: {
    playing: boolean;
    time: number;
    duration: number;
    speed: number;
    cameraMode: 'orbit' | 'chase' | 'low_hero' | 'top_map';
  };
}

export interface PlayerSaveData {
  cash: number;
  totalScore: number;
  surfboardStock: number;
  currentStopId: string;
  activeTourId: string;
  activeCategoryId: RaceCategoryId;
  freeRoamAllStates: boolean;
  ownedBodies: string[];
  ownedHairs: string[];
  ownedShades: string[];
  ownedJackets: string[];
  ownedBoards: string[];
  ownedCrews: string[];
  equipped: EquippedGear;
  records: Record<string, StopRecord>;
  settings: {
    musicEnabled: boolean;
    sfxEnabled: boolean;
    bloomEnabled: boolean;
  };
}
