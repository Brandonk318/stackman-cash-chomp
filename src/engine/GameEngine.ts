import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { resolveEquippedGear, TRAFFIC_SIGN_BOARDS, type ResolvedGear } from '../data/gear';
import { gameStore, MAX_SURFBOARD_STOCK } from '../data/store';
import { findExactTrick, getTrickByShortcut, hasLongerPrefix } from '../data/tricks';
import type {
  ChaserType,
  EquippedGear,
  HeldTrackItem,
  HudSnapshot,
  ReplayFrame,
  LandmarkStyle,
  RouteStop,
  RunResult,
  SavedReplay,
  SpecialBoardType,
  TrackItemType,
  TrickAnimType,
  TrickDefinition,
  TrickDir,
} from '../types';
import { audioEngine } from './AudioEngine';
import {
  createFinalSprintFlamePillarMesh,
  createHighwayHillMesh,
  createHugeBoostRampMesh,
  createLightTunnelSectionMesh,
  createScenicTunnelMesh,
  createSidetrackMesh,
  createSpecialPrizeMesh,
  createWallRunBuildingMesh,
  createZoneBannerGantryMesh,
  type WallRunStyle,
} from './coursePieces';
import { LivingWorld } from './livingWorld';
import {
  createBarrierMesh,
  createBoardBadgeSprite,
  createBoardPickupMesh,
  createChaserRig,
  createCoinMesh,
  createDroneMesh,
  createDroppedHazardMesh,
  createFinishArchMesh,
  createGantryMesh,
  createLandmarkScenery,
  createLootCrateMesh,
  createPegmanRig,
  createPlayerNameTagSprite,
  createRabidFanRig,
  createRampMesh,
  createRivalPegmanRig,
  createSubwayBusMesh,
  createThrownProjectileMesh,
  createTrackItemPickupMesh,
  createTrafficCarMesh,
  type ChaserRig,
  type PegmanRig,
  type RabidFanRig,
  type TrafficCarVariant,
} from './meshes';
import {
  multiplayerManager,
  type MultiplayerMember,
  type RemoteItemActionPacket,
  type RemoteRacerPacket,
} from './MultiplayerManager';
import { ReplayPlayer, ReplayRecorder, type ReplayCameraMode } from './ReplaySystem';
import { rustPhysics } from './RustPhysicsBridge';
import { createRoadTexture } from './signTextures';

export interface GameEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRunComplete: (result: RunResult) => void;
}

type RampType = 'kicker' | 'mega' | 'grind' | 'boost' | 'huge_boost';
type AnimName =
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

interface SkyRingData {
  mesh: THREE.Mesh;
  worldX: number;
  worldY: number;
  worldZ: number;
  collected: boolean;
}

interface RampFeature {
  type: RampType;
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  triggered: boolean;
  mesh: THREE.Group;
  skyRings?: SkyRingData[];
}

interface SidetrackItem {
  side: -1 | 1;
  centerZ: number;
  length: number;
  startZ: number;
  endZ: number;
  entered: boolean;
  reconnected: boolean;
  mesh: THREE.Group;
}

interface WallRunBuildingItem {
  side: -1 | 1;
  centerZ: number;
  length: number;
  startZ: number;
  endZ: number;
  entered: boolean;
  launched: boolean;
  mesh: THREE.Group;
}

interface SpecialPrizeItem {
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
  phase: number;
}

interface CoinItem {
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Mesh;
  phase: number;
}

interface LootItem {
  rarity: 'cash' | 'gear' | 'relic';
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
  phase: number;
}

interface BoardPickupItem {
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
  phase: number;
  neonGlow: string;
  boardCount: number; // 1..9 boards earned!
  specialType: SpecialBoardType;
}

interface RabidFanItem {
  side: -1 | 1;
  x: number;
  y: number;
  z: number;
  state: 'waiting' | 'vaulting' | 'chasing' | 'celebrating' | 'knocked';
  stateTimer: number;
  rig: RabidFanRig;
}

interface BarrierItem {
  x: number;
  z: number;
  hit: boolean;
  mesh: THREE.Group;
}

interface DroneItem {
  baseX: number;
  x: number;
  y: number;
  z: number;
  range: number;
  speed: number;
  phase: number;
  hitCooldown: number;
  mesh: THREE.Group;
}

interface TrackItemPickup {
  x: number;
  y: number;
  z: number;
  lane: -1 | 0 | 1;
  type: TrackItemType;
  collected: boolean;
  phase: number;
  mesh: THREE.Group;
}

interface ActiveProjectile {
  ownerId: string;
  type: 'shock_sign';
  lane: -1 | 0 | 1;
  x: number;
  z: number;
  speed: number;
  life: number;
  mesh: THREE.Group;
}

interface DroppedHazard {
  ownerId: string;
  type: 'traffic_cone' | 'oil_slick';
  lane: -1 | 0 | 1;
  x: number;
  z: number;
  life: number;
  triggered: boolean;
  mesh: THREE.Group;
}

interface HighwayHillItem {
  z: number;
  length: number;
  peakHeight: number;
  mesh: THREE.Group;
}

interface SubwayBusItem {
  id: number;
  lane: -1 | 0 | 1;
  x: number;
  z: number;
  width: number;
  length: number;
  roofY: number;
  rampLength: number;
  hitCooldown: number;
  blasted: boolean;
  mesh: THREE.Group;
}

interface TrafficVehicle {
  lane: -1 | 0 | 1;
  x: number;
  z: number;
  dir: -1 | 1; // -1 = cruising forward down highway, +1 = oncoming headlights
  speed: number;
  width: number;
  length: number;
  roofY: number;
  hitCooldown: number;
  blasted: boolean;
  mesh: THREE.Group;
}

interface RivalState {
  id: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  speed: number;
  targetX: number;
  laneTimer: number;
  surgeTimer: number;
  surgeCooldown: number;
  hasBag: boolean;
  snatchFlash: number;
  heldItem: TrackItemType | null;
  itemCooldown: number;
  slowTimer: number;
  remotePlayerId?: string;
  remoteName?: string;
  remotePacket?: RemoteRacerPacket;
  customRig?: PegmanRig;
  rig: ReturnType<typeof createRivalPegmanRig>;
}

function getLaneFromX(x: number): -1 | 0 | 1 {
  if (x < -2.1) return -1;
  if (x > 2.1) return 1;
  return 0;
}

function getTrackItemMeta(type: TrackItemType): HeldTrackItem {
  switch (type) {
    case 'shock_sign':
      return { type, name: 'SHOCK SIGN', emoji: '⚡', action: 'THROW' };
    case 'traffic_cone':
      return { type, name: 'CONE TRAP', emoji: '🚧', action: 'DROP' };
    case 'oil_slick':
      return { type, name: 'OIL SLICK', emoji: '🛢️', action: 'DROP' };
  }
}

interface ParticleData {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

interface ShockwaveRing {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SceneryCluster {
  side: -1 | 1;
  mesh: THREE.Group;
  z: number;
}

interface StreetLampPair {
  group: THREE.Group;
  z: number;
}

// ============================================================================
// Deterministic Seeded PRNG (Exact Course Reproduction for Runs & Replays)
// ============================================================================

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// ============================================================================
// Sky Dome & Retro Synthwave Sun Shaders
// ============================================================================

interface BiomeDef {
  name: string;
  emoji: string;
  skyTop: string;
  skyHorizon: string;
  fog: string;
  hemiSky: string;
  hemiGround: string;
  ground: string;
}

const BIOMES: BiomeDef[] = [
  { name: 'NEON CITY DUSK', emoji: '🌆', skyTop: '#1a0b3d', skyHorizon: '#ff4fa8', fog: '#3a1a6b', hemiSky: '#ff3cac', hemiGround: '#2b86c5', ground: '#ffffff' },
  { name: 'DESERT CANYON', emoji: '🏜️', skyTop: '#ff7a2f', skyHorizon: '#ffd08a', fog: '#e0703a', hemiSky: '#ffd27a', hemiGround: '#8a3b12', ground: '#ff9a3c' },
  { name: 'COASTAL OCEAN', emoji: '🌊', skyTop: '#1fa8d8', skyHorizon: '#bff6ff', fog: '#5fd3e8', hemiSky: '#bff6ff', hemiGround: '#0a6c8a', ground: '#3cd6ff' },
  { name: 'PINE MOUNTAINS', emoji: '🌲', skyTop: '#3d2a6b', skyHorizon: '#9be564', fog: '#2f5a4a', hemiSky: '#9be564', hemiGround: '#4b2a7a', ground: '#6bd66b' },
  { name: 'AURORA SNOW PEAKS', emoji: '🏔️', skyTop: '#0c1f3f', skyHorizon: '#7cffc4', fog: '#b9d8ff', hemiSky: '#7cffc4', hemiGround: '#e8f4ff', ground: '#dff0ff' },
];

function createSkyDome(skyTopHex: string, skyHorizonHex: string): THREE.Mesh {
  const geo = new THREE.SphereGeometry(620, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(skyTopHex) },
      uHorizonColor: { value: new THREE.Color(skyHorizonHex) },
      uGroundColor: { value: new THREE.Color('#060312') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      varying vec3 vWorldPos;
      void main() {
        float h = vWorldPos.y;
        vec3 col;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.52);
          col = mix(uHorizonColor, uTopColor, t);
          // Warm horizon glow band
          float band = exp(-h * 11.0) * 0.28;
          col += uHorizonColor * band;
        } else {
          float t = clamp(-h * 3.5, 0.0, 1.0);
          col = mix(uHorizonColor * 0.65, uGroundColor, t);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function createOutrunSun(topHex: string, bottomHex: string): THREE.Mesh {
  const geo = new THREE.CircleGeometry(62, 48);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uBottom: { value: new THREE.Color(bottomHex) },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 c = vUv - vec2(0.5);
        float r = length(c);
        if (r > 0.5) discard;
        // Outrun horizontal scanline cutouts on lower half
        if (vUv.y < 0.52) {
          float stripeFreq = 26.0;
          float s = fract(vUv.y * stripeFreq - uTime * 0.35);
          float cutWidth = mix(0.46, 0.08, vUv.y / 0.52);
          if (s < cutWidth) discard;
        }
        vec3 col = mix(uBottom, uTop, smoothstep(0.1, 0.92, vUv.y));
        float edgeGlow = smoothstep(0.5, 0.43, r);
        gl_FragColor = vec4(col * 0.84, edgeGlow * 0.92);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

function createNeonGridTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#060411';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.38;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, 253, 253);

  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1.5;
  for (let i = 64; i < 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 48);
  return tex;
}

// ============================================================================
// GameEngine Class
// ============================================================================

export class GameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private bloomEnabled = true;
  private isMobileDevice = false;
  private avgFrameMs = 16.6;
  private adaptiveScaleDropped = false;
  private resizeObserver: ResizeObserver;

  private worldGroup: THREE.Group | null = null;
  private skyDome: THREE.Mesh | null = null;
  private outrunSun: THREE.Mesh | null = null;
  private starsMesh: THREE.Points | null = null;
  private roadMesh: THREE.Mesh | null = null;
  private roadTexture: THREE.CanvasTexture | null = null;
  private sideGroundMesh: THREE.Mesh | null = null;
  private sideGridTex: THREE.CanvasTexture | null = null;
  private snatchRoadMesh: THREE.Mesh | null = null;
  private snatchRoadTexture: THREE.CanvasTexture | null = null;

  // Lighting
  private hemiLight: THREE.HemisphereLight | null = null;
  private dirLight: THREE.DirectionalLight | null = null;
  private ambLight: THREE.AmbientLight | null = null;

  // Player & Rivals
  private playerRig: PegmanRig | null = null;
  private resolvedGear: ResolvedGear | null = null;
  private currentStop: RouteStop | null = null;
  private equippedGear: EquippedGear | null = null;
  private rivals: RivalState[] = [];

  // Course Entities
  private livingWorld: LivingWorld | null = null;
  private courseLength = 1800;
  private snatchStartZ = -720;
  private snatchEndZ = -1296;
  private ramps: RampFeature[] = [];
  private sidetracks: SidetrackItem[] = [];
  private wallBuildings: WallRunBuildingItem[] = [];
  private specialPrizes: SpecialPrizeItem[] = [];
  private tunnelRings: THREE.Mesh[] = [];
  private sprintFlames: THREE.Mesh[] = [];
  private coins: CoinItem[] = [];
  private loots: LootItem[] = [];
  private boardPickups: BoardPickupItem[] = [];
  private trackItems: TrackItemPickup[] = [];
  private projectiles: ActiveProjectile[] = [];
  private droppedHazards: DroppedHazard[] = [];
  private rabidFans: RabidFanItem[] = [];
  private barriers: BarrierItem[] = [];
  private drones: DroneItem[] = [];
  private trafficVehicles: TrafficVehicle[] = [];
  private highwayHills: HighwayHillItem[] = [];
  private subwayBuses: SubwayBusItem[] = [];
  private lastBusRoofId = -1;
  private trailSamples: Array<{ x: number; y: number; z: number; tilt: number; rotX: number; rotY: number; rotZ: number; bodyY: number; t: number }> = [];
  private shadowTrailMesh: THREE.Mesh | null = null;
  private shadowTrailPos: Float32Array | null = null;
  private shadowTrailCol: Float32Array | null = null;
  private readonly shadowTrailColor = new THREE.Color('#f8fafc');
  private shadowTrailGhosts: Array<{ group: THREE.Group; mat: THREE.MeshBasicMaterial }> = [];
  private holoScanTex: THREE.CanvasTexture | null = null;
  private sceneryPool: SceneryCluster[] = [];
  private lampPool: StreetLampPair[] = [];
  private checkpointZs: number[] = [];
  private checkpointNames: string[] = [];

  // Live Shared-Link Multiplayer State
  private mpRemoteMembers: MultiplayerMember[] = [];
  private mpSendTimer = 0;
  private mpUnsubState: (() => void) | null = null;
  private mpUnsubItem: (() => void) | null = null;

  // Pooled 3D Particles + Shockwaves + Lightning Tether
  private particleMesh: THREE.InstancedMesh | null = null;
  private particles: ParticleData[] = [];
  private maxParticles = 320;
  private shockwaves: ShockwaveRing[] = [];
  private tetherLine: THREE.Line | null = null;
  private tetherTimer = 0;
  private tetherStart = new THREE.Vector3();
  private tetherEnd = new THREE.Vector3();
  private readonly dummyObj = new THREE.Object3D();

  // Loop & Lifecycle
  private rafId: number | null = null;
  private lastRafTime = 0;
  private paused = false;
  private disposed = false;
  private activeMode: 'idle' | 'run' | 'replay' = 'idle';

  // Run State
  private phase: HudSnapshot['phase'] = 'countdown';
  private countdownTimer = 3.0;
  private lastCountdownInt = 4;
  private elapsed = 0;
  private worldTime = 0;
  private timeScale = 1.0;
  private slowMoTimer = 0;
  private winTimer = 0;
  private winFireworkTimer = 0;
  private runCompleteFired = false;

  // Player Physics & Crisp Magnetic 3-Lane Alignment (-4.2, 0, +4.2) + Skyscraper Wall-Run
  private readonly laneXs = [-4.2, 0, 4.2] as const;
  private currentLane: -1 | 0 | 1 = 0;
  private onSidetrackSide: -1 | 0 | 1 = 0;
  private activeWallRun: WallRunBuildingItem | null = null;
  private wallRunTilt = 0;
  private wallSparkTimer = 0;
  private laneRepeatTimer = 0;
  private px = 0;
  private py = 0;
  private pz = 0;
  private vx = 0;
  private vy = 0;
  private speed = 0;
  private baseCruiseSpeed = 50;
  private maxBoostSpeed = 76;
  private jumpImpulse = 15.2;
  private magnetRadius = 4.6;
  private trickBonusMult = 1.0;

  private airborne = false;
  private airTime = 0;
  private grindingRamp: RampFeature | null = null;
  private grindSparkTimer = 0;
  private crouchCharge = 0;
  private boardTilt = 0;
  private boostMeter = 50;
  private boostBurstTimer = 0;
  private bailTimer = 0;
  private flameBoost = 0.2;
  private flameTrailTimer = 0;

  // Traffic-Sign Board On-Foot / Deploy System, Course Zones, Sidetracks & Rabid Fans
  private boardActive = false;
  private boardsCollected = 0;
  private boardTimeLeft = 0;
  private boardMaxTime = 9.0;
  private boardShieldReady = false;
  private specialBoardType: SpecialBoardType = 'normal';
  private heldItem: HeldTrackItem | null = null;
  private duckSlideTimer = 0;
  private duckSlideAnim: 'roll' | 'slide_front' | 'slide_back' = 'roll';
  private pendingAirRoll = false;
  private slideToggle = false;
  private slideSparkTimer = 0;
  private chaserRig: ChaserRig | null = null;
  private chaserActive: ChaserType | null = null;
  private chaserZOffset = 10;
  private stumbleWindowLeft = 0;
  private stumbleGraceTimer = 0;
  private continueSecondsLeft = 10;
  private continueReason = '';
  private continueInvulnTimer = 0;
  private lastSpaceTapMs = 0;
  private footstepSparkTimer = 0;
  private rabidFanAlert: string | null = null;
  private rabidFanAlertTimer = 0;
  private currentZoneIndex = 1;
  private biomeIndex = 0;
  private framePrevPz = 0;
  private readonly biomeTmp = new THREE.Color();
  private courseZoneName = 'ZONE 1 • INTERSTATE FREEWAY';
  private inBonusSidetrack = false;
  private coinStreak = 0;
  private coinStreakTimer = 0;

  // Tricks & Scoring
  private comboBuffer: TrickDir[] = [];
  private comboBufferTimer = 0;
  private activeTrick: TrickDefinition | null = null;
  private activeAnim: AnimName = 'run';
  private animTimer = 0;
  private animDuration = 0.6;
  private comboCount = 0;
  private comboPoints = 0;
  private score = 0;
  private cash = 0;
  private coinCash = 0;
  private lootCash = 0;
  private tricksLanded = 0;
  private bestCombo = 0;
  private snatchLootCount = 0;
  private rivalsSnatched = 0;
  private relicSnatched = false;
  private nearbyRivalSnatchable = false;
  private inSnatchZone = false;
  private checkpointIndex = 0;
  private currentPlace = 1;
  private gpsBanner = '';
  private gpsBannerTimer = 0;
  private calloutId = 0;
  private lastCallout: HudSnapshot['lastCallout'] = null;
  private calloutTimer = 0;
  private highlightFlagTimer = 0;
  private pendingReplayCallout: string | undefined = undefined;

  // Camera state
  private camPos = new THREE.Vector3(0, 5, 10);
  private camLook = new THREE.Vector3(0, 1.5, -10);
  private camShake = 0;
  private camFov = 66;
  private winOrbitAngle = 0;
  private replayOrbitAngle = 0;

  // Input state (Keyboard + Full-Screen Tap & Swipe Gestures)
  private keys = new Set<string>();
  private externalSteer: -1 | 0 | 1 = 0;
  private keyListenerBound = false;
  private swipeTargetX: number | null = null;
  private swipeCrouchTimer = 0;
  private pointerDown = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerStartMs = 0;
  private pointerSwiped = false;
  private lastSwipeDirH: -1 | 0 | 1 = 0;
  private lastSwipeDirV: -1 | 0 | 1 = 0;
  private lastTapMs = 0;
  private tapEmoteIdx = 0;

  // Replay System
  private recorder = new ReplayRecorder();
  private replayPlayer = new ReplayPlayer();
  private hudEmitTimer = 0;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    if (typeof location !== 'undefined' && location.search.includes('debug=1')) {
      (window as unknown as Record<string, unknown>).__stackDbg = this;
    }

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.isMobileDevice =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches &&
        window.innerWidth <= 960);

    if (this.isMobileDevice) {
      this.maxParticles = 140;
      this.bloomEnabled = false;
    }

    // Boot compiled Rust/WebAssembly physics, traffic, rival AI & coin kernel (11KB wasm32)
    void rustPhysics.init();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobileDevice,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    const maxDpr = this.isMobileDevice ? 1.0 : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.userSelect = 'none';
    container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      66,
      width / height,
      0.45,
      this.isMobileDevice ? 320 : 680
    );

    if (!this.isMobileDevice) {
      this.setupPostProcessing(width, height);
    }

    this.resizeObserver = new ResizeObserver(() => {
      this.handleResize();
    });
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.handleWindowResize);
  }

  // ==========================================================================
  // Public API
  // ==========================================================================

  public startRun(
    stop: RouteStop,
    equipped: EquippedGear,
    bloomEnabled?: boolean,
    remoteMembers?: MultiplayerMember[]
  ): void {
    if (this.disposed) return;
    if (typeof bloomEnabled === 'boolean') {
      this.bloomEnabled = bloomEnabled;
    }

    this.stop();
    this.activeMode = 'run';
    this.paused = false;
    this.currentStop = stop;
    this.equippedGear = { ...equipped };
    this.resolvedGear = resolveEquippedGear(equipped);
    const localId = multiplayerManager.getLocalPlayerId();
    this.mpRemoteMembers = (remoteMembers ?? []).filter((m) => m.playerId !== localId).slice(0, 3);
    this.mpSendTimer = 0;

    this.applyBoardStats(this.resolvedGear);
    this.buildWorld(stop, this.resolvedGear, false);
    this.resetRunState(stop);
    this.recorder.start(stop.id, stop.name, equipped);

    // Subscribe to live shared-link multiplayer racer positions & same-lane item actions!
    this.mpUnsubState?.();
    this.mpUnsubItem?.();
    this.mpUnsubState = multiplayerManager.onRemoteRacerPacket((packet: RemoteRacerPacket) => {
      const rival = this.rivals.find((r) => r.remotePlayerId === packet.playerId);
      if (rival) {
        rival.remotePacket = packet;
      }
    });
    this.mpUnsubItem = multiplayerManager.onRemoteItemAction((packet: RemoteItemActionPacket) => {
      if (this.activeMode !== 'run' || !this.worldGroup) return;
      const laneX = this.laneXs[packet.lane + 1] ?? packet.x;
      this.spawnItemAction(`mp_${packet.playerId}`, packet.itemType, packet.lane, laneX, packet.z, 68);
    });

    this.bindKeyboard();
    audioEngine.unlock();
    audioEngine.setIntensity('race');
    audioEngine.startMusic();
    audioEngine.playCountdown(3);
    this.lastCountdownInt = 3;

    this.emitHudSnapshot();
    this.startLoop();
  }

  public startReplay(replay: SavedReplay, stop: RouteStop, bloomEnabled?: boolean): void {
    if (this.disposed) return;
    if (typeof bloomEnabled === 'boolean') {
      this.bloomEnabled = bloomEnabled;
    }

    this.stop();
    this.activeMode = 'replay';
    this.paused = false;
    this.currentStop = stop;
    this.equippedGear = { ...replay.equipped };
    this.resolvedGear = resolveEquippedGear(replay.equipped);

    this.buildWorld(stop, this.resolvedGear, true);
    this.phase = 'replay';
    this.worldTime = 0;
    this.replayOrbitAngle = 0.55;
    this.calloutId = 0;
    this.lastCallout = null;
    this.gpsBanner = `REPLAY STUDIO • ${stop.city.toUpperCase()}, ${stop.code}`;

    this.replayPlayer.load(replay);
    const first = this.replayPlayer.getCurrentFrame();
    if (first) {
      this.applyReplayFrame(first, 0.016);
      this.snapReplayCamera(first);
    }

    audioEngine.unlock();
    audioEngine.setIntensity('race');
    audioEngine.setTempoFactor(1.0);

    this.emitHudSnapshot();
    this.startLoop();
  }

  public setBloomEnabled(enabled: boolean): void {
    this.bloomEnabled = enabled;
  }

  public pause(): void {
    if (this.activeMode === 'idle') return;
    this.paused = true;
    this.keys.clear();
    this.externalSteer = 0;
  }

  public resume(): void {
    if (this.activeMode === 'idle') return;
    this.paused = false;
    this.lastRafTime = performance.now();
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public triggerJump(): void {
    if (this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;

    const boardJumpMult = this.boardActive ? 1.18 : 1.0;

    if (this.activeWallRun) {
      // Vault dramatically off the skyscraper wall back toward the center lane!
      this.activeWallRun.launched = true;
      this.activeWallRun = null;
      this.currentLane = 0;
      this.airborne = true;
      this.airTime = 0;
      this.vy = this.jumpImpulse * 1.18 * boardJumpMult;
      this.flameBoost = 1.9;
      audioEngine.playJump(this.boardActive, true);
      this.pushCallout('🏙️ WALL-JUMP VAULT!', '✨', '#00f5ff');
      this.spawnShockwave(this.px, this.py, this.pz, '#00f5ff', 3.6);
      this.spawnBurst(this.px, this.py, this.pz, 18, ['#00f5ff', '#ffd426', '#ffffff'], 11);
      return;
    }

    if (this.grindingRamp) {
      // Pop cleanly off the grind rail for extra air combo!
      this.grindingRamp = null;
      this.airborne = true;
      this.vy = this.jumpImpulse * 1.05 * boardJumpMult;
      this.flameBoost = Math.max(this.flameBoost, 1.15);
      audioEngine.playJump(this.boardActive, true);
      this.spawnShockwave(this.px, this.py + 0.2, this.pz, '#ffbe0b', 2.4);
      this.spawnBurst(this.px, this.py + 0.2, this.pz, 14, ['#ffbe0b', '#00f5ff', '#ffffff'], 9);
      return;
    }

    if (!this.airborne) {
      // Subway Surfers instant jump-cancel out of a roll or board-slide!
      this.duckSlideTimer = 0;
      this.pendingAirRoll = false;
      this.activeTrick = null;

      // Check if player is currently near/on a ramp lip for a SUPER LAUNCH!
      const rampBonus = this.getNearRampLipBonus();
      const crouchBonus = 1 + clamp(this.crouchCharge, 0, 1) * 0.18;
      this.crouchCharge = 0;
      this.airborne = true;
      this.airTime = 0;
      this.vy = this.jumpImpulse * crouchBonus * rampBonus * boardJumpMult;
      this.flameBoost = Math.max(this.flameBoost, rampBonus > 1.05 ? 1.55 : 0.95);
      if (rampBonus > 1.05) {
        const effectiveMax = this.maxBoostSpeed * (this.boardActive ? 1.16 : 1.0);
        this.speed = Math.min(effectiveMax + 6, this.speed + 8);
        this.pushCallout('SUPER LIP LAUNCH!', '🚀', '#00f5ff');
        audioEngine.playMegaRamp();
        this.spawnShockwave(this.px, this.py + 0.2, this.pz, '#00f5ff', 3.4);
      } else {
        audioEngine.playJump(this.boardActive, crouchBonus > 1.06);
        this.spawnShockwave(this.px, this.py + 0.12, this.pz, this.resolvedGear?.board.neonGlow || '#00f5ff', 2.0);
      }
      this.spawnBurst(this.px, this.py + 0.15, this.pz, 12, ['#00f5ff', '#ffe600', '#ffffff'], 8);
    }
  }

  public triggerBoardDeploy(): void {
    if (this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;
    if (this.boardActive) return;

    this.boardsCollected = gameStore.getSurfboardStock();
    if (this.boardsCollected <= 0 || !gameStore.consumeSurfboard()) {
      this.pushCallout('EARN SIGN BOARDS ON TRACK!', '🪧', '#ffbe0b');
      this.emitHudSnapshot();
      return;
    }

    this.boardsCollected = gameStore.getSurfboardStock();
    this.boardActive = true;
    this.boardMaxTime = 9.0;
    this.boardTimeLeft = this.boardMaxTime;
    this.boardShieldReady = true;

    this.activeTrick = null;
    this.activeAnim = 'board_deploy';
    this.animTimer = 0;
    this.animDuration = 0.44;

    if (!this.airborne && !this.grindingRamp) {
      this.airborne = true;
      this.airTime = 0;
      this.vy = 7.8;
      this.py = Math.max(this.py, 0.1);
    }

    this.speed = Math.min(this.maxBoostSpeed * 1.16 + 8, this.speed + 12);
    this.boostBurstTimer = Math.max(this.boostBurstTimer, 1.2);
    this.flameBoost = 2.1;
    this.camShake = Math.max(this.camShake, 0.25);

    const boardGlow = this.resolvedGear?.board.neonGlow || '#00f0ff';
    audioEngine.playBoardDeploy();
    this.spawnShockwave(this.px, this.py + 0.3, this.pz, boardGlow, 4.2);
    this.spawnBurst(this.px, this.py + 0.5, this.pz, 26, [boardGlow, '#ffe600', '#ffffff'], 12);
    this.pushCallout(`🏄 SIGN BOARD DEPLOYED (9s)! ${this.boardsCollected} LEFT`, '🏄', boardGlow);
    this.emitHudSnapshot();
  }

  public triggerDuckOrSlide(preferBack?: boolean): void {
    if (this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;
    if (this.grindingRamp || this.activeWallRun || this.bailTimer > 0) return;

    // Subway Surfers Fast Air-Drop Slam -> Keeps full forward momentum & chains immediately into Duck-Roll / Slide on landing!
    if (this.airborne) {
      if (this.boardActive && this.specialBoardType === 'jet') return;
      this.vy = Math.min(this.vy, -42);
      this.pendingAirRoll = true;
      this.slowMoTimer = 0;
      this.activeTrick = null;
      this.comboBuffer = [];
      this.comboBufferTimer = 0;
      this.spawnBurst(this.px, this.py + 0.2, this.pz, 8, ['#00f5ff', '#ffe600'], 6);
      return;
    }

    if (this.boardActive) {
      // On Traffic-Sign Surfboard -> Alternate or steer FRONT-DOWN / BACK-DOWN low power-slide!
      const useBack = typeof preferBack === 'boolean' ? preferBack : this.slideToggle;
      this.slideToggle = !useBack;
      this.duckSlideAnim = useBack ? 'slide_back' : 'slide_front';
      this.duckSlideTimer = 0.68;
      this.activeTrick = null;
      this.activeAnim = this.duckSlideAnim;
      this.animTimer = 0;
      this.animDuration = 0.68;
      this.crouchCharge = 1.0;
      const glow = this.resolvedGear?.board.neonGlow || '#00f5ff';
      this.spawnBurst(this.px, 0.14, this.pz + 0.35, 14, [glow, '#ffe600', '#ffffff'], 9);
      audioEngine.playJump(true, false);
    } else {
      // On Foot -> Tight athletic forward 360° tuck-and-roll under obstacles!
      this.duckSlideAnim = 'roll';
      this.duckSlideTimer = 0.62;
      this.activeTrick = null;
      this.activeAnim = 'roll';
      this.animTimer = 0;
      this.animDuration = 0.62;
      this.crouchCharge = 1.0;
      this.speed = Math.min(this.maxBoostSpeed, this.speed + 3.5);
      this.spawnBurst(this.px, 0.2, this.pz + 0.25, 10, ['#ffbe0b', '#00f5ff', '#ffffff'], 7);
    }
  }

  public triggerUseItem(direction?: 'forward' | 'backward'): boolean {
    if (this.activeMode !== 'run' || this.paused) return false;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return false;
    if (!this.heldItem) return false;

    const item = this.heldItem;
    this.heldItem = null;
    const lane = this.onSidetrackSide !== 0 ? this.onSidetrackSide : this.currentLane;
    const laneX = this.onSidetrackSide !== 0 ? this.onSidetrackSide * 12.8 : this.laneXs[lane + 1];

    // Let player choose SAME-LANE FORWARD THROW or SAME-LANE BACKWARD DROP on demand!
    let resolvedType: TrackItemType = item.type;
    if (direction === 'forward') {
      resolvedType = 'shock_sign';
    } else if (direction === 'backward') {
      resolvedType = item.type === 'oil_slick' ? 'oil_slick' : 'traffic_cone';
    }

    this.spawnItemAction('player', resolvedType, lane, laneX, this.pz, this.speed);

    // Sync live in shared-link multiplayer rooms so friends see the exact same-lane throw or drop!
    if (multiplayerManager.isActiveSession()) {
      multiplayerManager.sendItemAction({
        playerId: multiplayerManager.getLocalPlayerId(),
        itemType: resolvedType,
        lane,
        x: laneX,
        z: this.pz,
      });
    }

    this.emitHudSnapshot();
    return true;
  }

  private spawnItemAction(
    ownerId: string,
    itemType: TrackItemType,
    lane: -1 | 0 | 1,
    laneX: number,
    originZ: number,
    ownerSpeed: number
  ): void {
    if (!this.worldGroup) return;

    if (itemType === 'shock_sign') {
      // Throw spinning Shock-Sign straight forward down the EXACT SAME LANE!
      const mesh = createThrownProjectileMesh();
      const startZ = originZ - 2.4;
      mesh.position.set(laneX, 0.95, startZ);
      this.worldGroup.add(mesh);
      this.projectiles.push({
        ownerId,
        type: 'shock_sign',
        lane,
        x: laneX,
        z: startZ,
        speed: Math.max(ownerSpeed + 46, 98),
        life: 3.4,
        mesh,
      });
      this.spawnBurst(laneX, 1.0, startZ, 12, ['#00f5ff', '#ffe600', '#ffffff'], 9);
      if (ownerId === 'player') {
        audioEngine.playLootSnatch();
        this.pushCallout('⚡ THREW SHOCK SIGN DOWN LANE!', '⚡', '#00f5ff');
      }
    } else {
      // Drop Traffic Cone Trap or Oil Slick behind racer in the EXACT SAME LANE!
      const mesh = createDroppedHazardMesh(itemType);
      const dropZ = originZ + 3.4;
      mesh.position.set(laneX, 0, dropZ);
      this.worldGroup.add(mesh);
      this.droppedHazards.push({
        ownerId,
        type: itemType,
        lane,
        x: laneX,
        z: dropZ,
        life: 16.0,
        triggered: false,
        mesh,
      });
      this.spawnBurst(
        laneX,
        0.35,
        dropZ,
        12,
        itemType === 'traffic_cone' ? ['#ff6b00', '#ffffff'] : ['#d946ef', '#39ff14'],
        8
      );
      if (ownerId === 'player') {
        audioEngine.playUiClick();
        this.pushCallout(
          itemType === 'traffic_cone' ? '🚧 DROPPED CONE TRAP BEHIND!' : '🛢️ DROPPED OIL SLICK BEHIND!',
          itemType === 'traffic_cone' ? '🚧' : '🛢️',
          itemType === 'traffic_cone' ? '#ff6b00' : '#d946ef'
        );
      }
    }
  }

  public acceptContinue(): void {
    if (this.activeMode !== 'run' || this.phase !== 'continue_prompt') return;
    // Hook ready for Ad / Pay integration later — resumes cleanly right where you crashed!
    this.phase = this.inSnatchZone ? 'snatch_zone' : 'racing';
    this.continueSecondsLeft = 10;
    this.continueReason = '';
    this.continueInvulnTimer = 2.6;
    this.stumbleWindowLeft = 0;
    this.stumbleGraceTimer = 0.8;
    this.bailTimer = 0;
    this.activeAnim = this.getDefaultGroundAnim();
    this.clearChaser();
    this.speed = Math.max(this.baseCruiseSpeed * 0.9, this.speed);
    this.boostBurstTimer = Math.max(this.boostBurstTimer, 1.0);
    audioEngine.playBoardDeploy();
    this.spawnShockwave(this.px, this.py + 0.4, this.pz, '#39ff14', 4.6);
    this.pushCallout('🔥 CONTINUED! GO GO GO!', '🔥', '#39ff14');
    this.emitHudSnapshot();
  }

  public declineContinue(): void {
    if (this.activeMode !== 'run' || this.phase !== 'continue_prompt') return;
    this.finishRunEarly();
  }

  private triggerContinuePrompt(reason: string): void {
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;
    this.phase = 'continue_prompt';
    this.continueSecondsLeft = 10.0;
    this.continueReason = reason;
    this.speed = 0;
    this.activeAnim = 'bail';
    this.bailTimer = 1.0;
    this.camShake = 0.45;
    audioEngine.playCrash();
    this.spawnBurst(this.px, this.py + 0.8, this.pz, 28, ['#ff006e', '#ffbe0b', '#ffffff'], 12);
    this.emitHudSnapshot();
  }

  private finishRunEarly(): void {
    if (this.runCompleteFired || !this.currentStop) return;
    this.phase = 'finished';
    this.runCompleteFired = true;
    this.clearChaser();
    const stop = this.currentStop;
    const savedReplay: SavedReplay = this.recorder.finalize(Math.round(this.score), 4);
    const cashEarned = Math.max(0, Math.round(this.cash));
    this.callbacks.onRunComplete({
      stop,
      place: 4,
      totalRacers: 4,
      timeSeconds: Math.max(0.1, Number(this.elapsed.toFixed(2))),
      score: Math.round(this.score),
      cashEarned,
      tricksLanded: this.tricksLanded,
      bestCombo: this.bestCombo,
      lootSnatched: this.snatchLootCount,
      rivalsSnatched: this.rivalsSnatched,
      relicSnatched: this.relicSnatched,
      rank: 'C',
      stars: 1,
      replay: savedReplay,
    });
  }

  private spawnChaser(): void {
    if (!this.worldGroup) return;
    this.clearChaser();
    const pool: ChaserType[] = ['police', 'dog', 'dragon'];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    const rig = createChaserRig(picked);
    rig.group.position.set(this.px, 0, this.pz + 8.5);
    this.worldGroup.add(rig.group);
    this.chaserRig = rig;
    this.chaserActive = picked;
    this.chaserZOffset = 8.5;
  }

  private clearChaser(): void {
    if (this.chaserRig && this.worldGroup) {
      this.worldGroup.remove(this.chaserRig.group);
    }
    this.chaserRig = null;
    this.chaserActive = null;
  }

  private explodeBoardSave(calloutText: string): void {
    // ── SUBWAY SURFERS HOVERBOARD EXPLOSION SAVE ─────────────────────────────
    // Direct hit while riding a board EXPLODES the board, clears nearby obstacles,
    // shakes off any chaser, drops you cleanly back on foot with brief invuln, and YOU KEEP PLAYING!
    const glow = this.resolvedGear?.board.neonGlow || '#00f5ff';
    this.boardActive = false;
    this.boardTimeLeft = 0;
    this.specialBoardType = 'normal';
    this.boardShieldReady = false;
    this.continueInvulnTimer = 2.2;
    this.stumbleGraceTimer = 2.2;
    this.stumbleWindowLeft = 0;
    this.clearChaser();
    this.bailTimer = 0;
    this.duckSlideTimer = 0;
    this.pendingAirRoll = false;
    this.activeTrick = null;
    this.activeAnim = 'run';
    this.speed = Math.max(this.baseCruiseSpeed * 0.92, this.speed);
    this.camShake = Math.max(this.camShake, 0.42);

    // Massive double shockwave + fiery/neon board explosion burst!
    audioEngine.playBoardShieldBreak();
    audioEngine.playCrash();
    this.spawnShockwave(this.px, this.py + 0.5, this.pz, '#ff6a00', 7.2);
    this.spawnShockwave(this.px, this.py + 0.65, this.pz, glow, 5.4);
    this.spawnBurst(
      this.px,
      this.py + 0.7,
      this.pz,
      46,
      ['#ff6a00', '#ffbe0b', '#ff006e', glow, '#ffffff'],
      15
    );

    // Blast away nearby obstacles ahead (36m blast radius, just like Subway Surfers hoverboard explosion!)
    for (const b of this.barriers) {
      if (!b.hit && b.z <= this.pz + 6 && b.z >= this.pz - 36) {
        b.hit = true;
        b.mesh.visible = false;
        this.spawnBurst(b.x, 0.9, b.z, 12, ['#ff6a00', '#ffbe0b', glow], 9);
      }
    }
    for (const d of this.drones) {
      if (d.z <= this.pz + 6 && d.z >= this.pz - 36) {
        d.hitCooldown = 2.8;
      }
    }
    for (const tv of this.trafficVehicles) {
      if (!tv.blasted && tv.z <= this.pz + 8 && tv.z >= this.pz - 36) {
        tv.blasted = true;
        tv.mesh.visible = false;
        this.spawnBurst(tv.x, 1.2, tv.z, 18, ['#ff6a00', '#ffbe0b', glow, '#ffffff'], 12);
      }
    }
    for (const fan of this.rabidFans) {
      if (fan.state === 'chasing' && Math.abs(fan.z - this.pz) < 28) {
        fan.state = 'knocked';
        fan.stateTimer = 0;
      }
    }

    this.pushCallout(calloutText, '💥', '#ffbe0b');
    this.emitHudSnapshot();
  }

  private handleStumbleOrCatch(reason: string, color: string): void {
    if (this.continueInvulnTimer > 0) return;

    // Subway Surfers style: if hit while on board, the board EXPLODES and saves you!
    if (this.boardActive) {
      this.explodeBoardSave('💥 BOARD EXPLODED! SAVED YOUR RUN!');
      return;
    }

    if (this.stumbleGraceTimer > 0) return;

    // Two stumbles within 6 seconds -> Pursuer catches you & triggers 10s Continue Timer!
    if (this.stumbleWindowLeft > 0) {
      const chaserLabel =
        this.chaserActive === 'police'
          ? '🚓 BUSTED BY POLICE!'
          : this.chaserActive === 'dog'
            ? '🐕 CAUGHT BY GUARD DOG!'
            : this.chaserActive === 'dragon'
              ? '🐉 SCORCHED BY FIRE DRAGON!'
              : '2 STUMBLES IN 6 SECONDS!';
      this.triggerContinuePrompt(`${chaserLabel} (2 STUMBLES IN 6s)`);
      return;
    }

    // 1st stumble (Near-Hit!) -> 6-second danger window + Police / Dog / Fire Dragon chase!
    this.stumbleWindowLeft = 6.0;
    this.stumbleGraceTimer = 0.65;
    this.speed = Math.max(24, this.speed * 0.72);
    this.bailTimer = 0.48;
    this.activeTrick = null;
    this.activeAnim = 'bail';
    this.animTimer = 0;
    this.animDuration = 0.48;
    this.camShake = Math.max(this.camShake, 0.32);
    this.comboCount = 0;
    this.comboPoints = 0;
    this.comboBuffer = [];
    this.spawnChaser();
    audioEngine.playCrash();
    const chaseTag =
      this.chaserActive === 'police'
        ? '🚓 POLICE CHASE!'
        : this.chaserActive === 'dog'
          ? '🐕 GUARD DOG CHASE!'
          : '🐉 FIRE DRAGON CHASE!';
    this.pushCallout(`${reason} ${chaseTag} DON'T STUMBLE!`, '🚨', color);
    this.emitHudSnapshot();
  }

  public triggerTrickDir(dir: TrickDir): void {
    if (this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;
    if (!this.airborne && !this.grindingRamp) return;

    this.comboBuffer.push(dir);
    if (this.comboBuffer.length > 3) {
      this.comboBuffer = this.comboBuffer.slice(-3);
    }

    const exact = findExactTrick(this.comboBuffer);
    const canExtend = hasLongerPrefix(this.comboBuffer);

    if (!canExtend) {
      if (exact) {
        this.comboBuffer = [];
        this.comboBufferTimer = 0;
        this.executeTrick(exact, true);
      } else {
        // Fallback: fire previous valid prefix if one existed, then evaluate latest dir
        const prev = this.comboBuffer.slice(0, -1);
        const prevTrick = findExactTrick(prev);
        if (prevTrick) {
          this.executeTrick(prevTrick, true);
        }
        const single: TrickDir[] = [dir];
        const singleExact = findExactTrick(single);
        const singleCanExtend = hasLongerPrefix(single);
        if (singleCanExtend) {
          this.comboBuffer = single;
          this.comboBufferTimer = 0.24;
        } else {
          this.comboBuffer = [];
          this.comboBufferTimer = 0;
          if (singleExact) {
            this.executeTrick(singleExact, true);
          }
        }
      }
    } else {
      // Hold briefly for 2- or 3-step chain; auto-executes when timer expires
      this.comboBufferTimer = 0.24;
    }

    this.emitHudSnapshot();
  }

  public triggerShortcut(key: string): void {
    if (this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;

    const lower = key.toLowerCase();
    // If 'e' is pressed when a rival is snatchable, prioritize rival snatch!
    if (lower === 'e' && this.trySnatchNearbyRival()) {
      return;
    }

    const trick = getTrickByShortcut(lower);
    if (!trick) return;

    this.comboBuffer = [];
    this.comboBufferTimer = 0;
    const isAir = this.airborne || this.grindingRamp !== null;
    this.executeTrick(trick, isAir);
    this.emitHudSnapshot();
  }

  public triggerSnatch(): void {
    if (this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;

    if (this.trySnatchNearbyRival()) {
      return;
    }

    // Otherwise fire Nitro Flame Turbo Boost if enough meter!
    if (this.boostMeter >= 20) {
      this.boostMeter = Math.max(0, this.boostMeter - 26);
      this.boostBurstTimer = 1.1;
      const effectiveMax = this.maxBoostSpeed * (this.boardActive ? 1.16 : 1.0);
      this.speed = Math.min(effectiveMax + 10, this.speed + 16);
      this.flameBoost = 2.1;
      this.camShake = Math.max(this.camShake, 0.28);
      audioEngine.playJump();
      this.pushCallout('NITRO FLAME BOOST!', '🔥', '#ff8c00');
      this.spawnShockwave(this.px, this.py + 0.5, this.pz, '#ff6d00', 3.2);
      this.spawnBurst(this.px, this.py + 0.7, this.pz, 22, ['#fff7b2', '#ff8c00', '#ff006e'], 12);
      this.emitHudSnapshot();
    }
  }

  public setSteerInput(dir: -1 | 0 | 1): void {
    this.externalSteer = dir;
  }

  public replayTogglePlay(): void {
    if (this.activeMode !== 'replay') return;
    this.replayPlayer.togglePlay();
    this.emitHudSnapshot();
  }

  public replaySetSpeed(speed: number): void {
    if (this.activeMode !== 'replay') return;
    this.replayPlayer.setSpeed(speed);
    audioEngine.setTempoFactor(clamp(speed, 0.25, 2.0));
    this.emitHudSnapshot();
  }

  public replaySeek(timeSec: number): void {
    if (this.activeMode !== 'replay') return;
    this.replayPlayer.seek(timeSec);
    const frame = this.replayPlayer.getCurrentFrame();
    if (frame) {
      this.applyReplayFrame(frame, 0.016);
    }
    this.emitHudSnapshot();
  }

  public replaySetCamera(mode: ReplayCameraMode): void {
    if (this.activeMode !== 'replay') return;
    this.replayPlayer.setCameraMode(mode);
    const frame = this.replayPlayer.getCurrentFrame();
    if (frame) {
      this.snapReplayCamera(frame);
    }
    this.emitHudSnapshot();
  }

  public replayJumpToHighlight(): void {
    if (this.activeMode !== 'replay') return;
    this.replayPlayer.jumpToHighlight();
    this.replayPlayer.play();
    const frame = this.replayPlayer.getCurrentFrame();
    if (frame) {
      this.applyReplayFrame(frame, 0.016);
      this.snapReplayCamera(frame);
    }
    this.emitHudSnapshot();
  }

  public stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.mpUnsubState?.();
    this.mpUnsubState = null;
    this.mpUnsubItem?.();
    this.mpUnsubItem = null;
    this.unbindKeyboard();
    this.keys.clear();
    this.externalSteer = 0;
    this.activeMode = 'idle';
    this.paused = false;
    this.disposeWorld();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();

    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleWindowResize);

    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.bloomPass = null;

    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ==========================================================================
  // Post-Processing & Resize
  // ==========================================================================

  private setupPostProcessing(width: number, height: number): void {
    try {
      const composer = new EffectComposer(this.renderer);
      const renderPass = new RenderPass(this.scene, this.camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
        0.18,
        0.34,
        0.90
      );
      const outputPass = new OutputPass();

      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);

      this.composer = composer;
      this.bloomPass = bloomPass;
    } catch {
      this.composer = null;
      this.bloomPass = null;
    }
  }

  private handleWindowResize = (): void => {
    this.handleResize();
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);

    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.setSize(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5)));
    }
  }

  // ==========================================================================
  // Keyboard Input
  // ==========================================================================

  private bindKeyboard(): void {
    if (this.keyListenerBound) return;
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    this.keyListenerBound = true;
  }

  private unbindKeyboard(): void {
    if (!this.keyListenerBound) return;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.pointerDown = false;
    this.keyListenerBound = false;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.activeMode !== 'run' || this.paused) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    audioEngine.unlock();
    this.pointerDown = true;
    this.pointerSwiped = false;
    this.lastSwipeDirH = 0;
    this.lastSwipeDirV = 0;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.pointerStartMs = performance.now();
  };

  private stepLane(dir: -1 | 1): void {
    // If currently wall-running a skyscraper and steering AWAY from the wall -> vault cleanly back onto the road!
    if (this.activeWallRun && dir === -this.activeWallRun.side) {
      const awaySide = -this.activeWallRun.side as -1 | 1;
      this.activeWallRun = null;
      this.currentLane = awaySide === -1 ? 0 : 0;
      this.airborne = true;
      this.airTime = 0;
      this.vy = 14.5 * (this.boardActive ? 1.15 : 1.0);
      this.flameBoost = 1.8;
      audioEngine.playJump(this.boardActive, true);
      this.pushCallout('🏙️ WALL-JUMP VAULT!', '✨', '#00f5ff');
      this.spawnShockwave(this.px, this.py, this.pz, '#00f5ff', 3.4);
      return;
    }

    // If currently on a Bonus Sidetrack and steering back toward the main road
    if (this.onSidetrackSide !== 0) {
      if (dir === -this.onSidetrackSide) {
        this.currentLane = this.onSidetrackSide;
        this.onSidetrackSide = 0;
      }
      return;
    }

    // Check if steering outward from outer lane into an active Bonus Sidetrack split!
    if (this.currentLane === dir) {
      for (const st of this.sidetracks) {
        if (this.pz <= st.startZ + 14 && this.pz >= st.endZ - 2 && st.side === dir) {
          this.onSidetrackSide = dir;
          return;
        }
      }
    }

    // Standard crisp magnetic 3-lane snap: -1 (Left -4.2) <-> 0 (Center 0) <-> +1 (Right +4.2)
    const next = clamp(this.currentLane + dir, -1, 1) as -1 | 0 | 1;
    this.currentLane = next;
  }

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;

    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;
    const threshold = 34;

    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    e.preventDefault();
    this.pointerSwiped = true;

    if (Math.abs(dx) >= Math.abs(dy)) {
      const dir: -1 | 1 = dx < 0 ? -1 : 1;
      // One lane step per swipe stroke; only a deliberate reversal allows another.
      if (dir === this.lastSwipeDirH) {
        this.pointerStartX = e.clientX;
        this.pointerStartY = e.clientY;
        return;
      }
      this.lastSwipeDirH = dir;
      this.lastSwipeDirV = 0;
      if (this.grindingRamp) {
        this.triggerTrickDir(dir < 0 ? 'L' : 'R');
      } else {
        // Switch lanes freely BOTH on the ground AND in mid-air!
        this.stepLane(dir);
      }
    } else if ((dy < 0 ? -1 : 1) === this.lastSwipeDirV) {
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;
      return;
    } else if (dy < 0) {
      this.lastSwipeDirV = -1;
      this.lastSwipeDirH = 0;
      // Swipe UP: Jump on ground / vault off wall, Flip in mid-air!
      if (this.airborne) {
        this.triggerTrickDir('U');
      } else {
        this.triggerJump();
      }
    } else {
      this.lastSwipeDirV = 1;
      this.lastSwipeDirH = 0;
      // Swipe DOWN: Fast Air-Drop Slam in mid-air (keeping full momentum) -> Roll/Slide on ground!
      this.triggerDuckOrSlide();
    }

    // Re-anchor origin so fluid multi-swipes (zig-zag or air combos) work in one continuous stroke!
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
  };

  private onPointerUp = (): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.activeMode !== 'run' || this.paused) return;
    if (this.phase !== 'racing' && this.phase !== 'snatch_zone') return;

    const now = performance.now();
    if (!this.pointerSwiped && now - this.pointerStartMs < 320) {
      const isDoubleTap = now - this.lastTapMs <= 340;
      this.lastTapMs = isDoubleTap ? 0 : now;

      if (isDoubleTap) {
        // Double-Tap anywhere on screen -> Deploy Traffic-Sign Surfboard for 9s!
        this.triggerBoardDeploy();
      } else if (this.nearbyRivalSnatchable) {
        // Single tap beside rival -> Snatch their loot bag!
        this.triggerSnatch();
      } else if (this.airborne) {
        // Single tap mid-air -> Flashy cycling Dance / Emote / Taunt!
        const emotes = ['1', 'q', '2', 'e', '3', 'r', '4', 'f'];
        const key = emotes[this.tapEmoteIdx % emotes.length];
        this.tapEmoteIdx++;
        this.triggerShortcut(key);
      }
    }
  };

  private onPointerCancel = (): void => {
    this.pointerDown = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.activeMode !== 'run' || this.paused) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const wasDown = this.keys.has(code);
    this.keys.add(code);
    if (wasDown || e.repeat) return;

    audioEngine.unlock();

    if (code === 'Space') {
      const now = performance.now();
      const isDoubleTap = now - this.lastSpaceTapMs <= 450;
      this.lastSpaceTapMs = now;
      if (
        isDoubleTap &&
        !this.boardActive &&
        gameStore.getSurfboardStock() > 0 &&
        (this.phase === 'racing' || this.phase === 'snatch_zone')
      ) {
        this.triggerBoardDeploy();
      } else {
        this.triggerJump();
      }
      return;
    }

    if (code === 'KeyB') {
      this.triggerBoardDeploy();
      return;
    }

    if (code === 'KeyX' || code === 'KeyF') {
      this.triggerUseItem('forward');
      return;
    }

    if (code === 'KeyC' || code === 'KeyV') {
      this.triggerUseItem('backward');
      return;
    }

    if (code === 'KeyG') {
      this.triggerUseItem();
      return;
    }

    if (code === 'ShiftLeft' || code === 'ShiftRight') {
      if (this.nearbyRivalSnatchable) {
        this.triggerSnatch();
      } else if (this.heldItem) {
        this.triggerUseItem();
      } else {
        this.triggerSnatch();
      }
      return;
    }

    // Crisp magnetic 3-lane snap BOTH on the ground AND in mid-air!
    if ((this.phase === 'racing' || this.phase === 'snatch_zone') && !this.grindingRamp) {
      if (code === 'ArrowLeft' || code === 'KeyA') {
        this.stepLane(-1);
        this.laneRepeatTimer = 0.32;
        return;
      }
      if (code === 'ArrowRight' || code === 'KeyD') {
        this.stepLane(1);
        this.laneRepeatTimer = 0.32;
        return;
      }
    }

    // ArrowDown / KeyS: Fast Air-Drop Slam in mid-air (keeping full momentum) OR Ground Duck-Roll / Low Slide!
    if (
      (this.phase === 'racing' || this.phase === 'snatch_zone') &&
      (code === 'ArrowDown' || code === 'KeyS')
    ) {
      if (this.grindingRamp) {
        this.grindingRamp = null;
        this.airborne = true;
      }
      this.triggerDuckOrSlide();
      return;
    }

    // Directional air-trick combos when airborne or grinding!
    if (this.airborne || this.grindingRamp) {
      if (code === 'ArrowUp' || code === 'KeyW') {
        this.triggerTrickDir('U');
        return;
      }
      if (this.grindingRamp && (code === 'ArrowLeft' || code === 'KeyA')) {
        this.triggerTrickDir('L');
        return;
      }
      if (this.grindingRamp && (code === 'ArrowRight' || code === 'KeyD')) {
        this.triggerTrickDir('R');
        return;
      }
    }

    // Instant shortcut tricks & taunts + E for Rival Snatch / Wave
    if (code === 'Digit1') {
      this.triggerShortcut('1');
    } else if (code === 'Digit2') {
      this.triggerShortcut('2');
    } else if (code === 'Digit3') {
      this.triggerShortcut('3');
    } else if (code === 'Digit4') {
      this.triggerShortcut('4');
    } else if (code === 'KeyQ') {
      this.triggerShortcut('q');
    } else if (code === 'KeyE') {
      this.triggerShortcut('e');
    } else if (code === 'KeyR') {
      this.triggerShortcut('r');
    } else if (code === 'KeyF') {
      this.triggerShortcut('f');
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  // ==========================================================================
  // World & Deterministic Course Construction
  // ==========================================================================

  private applyBoardStats(gear: ResolvedGear): void {
    const s = gear.board.stats;
    this.baseCruiseSpeed = 48 + (s.speed - 5) * 2.1;
    this.maxBoostSpeed = 72 + (s.speed - 5) * 2.4;
    this.jumpImpulse = 14.8 + (s.air - 5) * 0.52;
    this.magnetRadius = 2.8 + s.magnet * 0.36;
    this.trickBonusMult = 1.0 + (s.trickBonus - 5) * 0.08;
  }

  private buildWorld(stop: RouteStop, gear: ResolvedGear, isReplay: boolean): void {
    this.disposeWorld();

    // Apply race-category speed scaling (Tier 1 Sunset 1.0x -> Tier 9 Continental Apex 1.22x)
    const catSpeedMult = stop.speedMultiplier ?? 1;
    this.baseCruiseSpeed *= catSpeedMult;
    this.maxBoostSpeed *= catSpeedMult;

    const world = new THREE.Group();
    this.worldGroup = world;
    this.scene.add(world);

    // Fog & background
    const fogColor = new THREE.Color(stop.theme.fogColor);
    this.scene.background = new THREE.Color(stop.theme.skyTop);
    this.scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.0042);

    // Lighting
    this.ambLight = new THREE.AmbientLight(0xdbeafe, 0.72);
    world.add(this.ambLight);

    this.hemiLight = new THREE.HemisphereLight(
      new THREE.Color(stop.theme.neonPrimary),
      new THREE.Color(stop.theme.neonSecondary),
      0.85
    );
    world.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff7eb, 1.48);
    this.dirLight.position.set(18, 36, 24);
    world.add(this.dirLight);

    // Subtle cool studio back-rim light for smooth modern 3D silhouettes & glossy highlights!
    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
    rimLight.position.set(-16, 14, -22);
    world.add(rimLight);

    // Sky Dome, Outrun Sun (tinted per color-palette category!) & Starfield
    this.skyDome = createSkyDome(stop.theme.skyTop, stop.theme.skyHorizon);
    world.add(this.skyDome);

    this.outrunSun = createOutrunSun(stop.sunColor ?? '#ffd86b', stop.theme.skyHorizon);
    this.outrunSun.position.set(0, 98, -480);
    world.add(this.outrunSun);

    const starCount = 420;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starRng = createRng(hashString(stop.id + '_stars'));
    const starPalette = [
      new THREE.Color('#ffffff'),
      new THREE.Color(stop.theme.neonPrimary),
      new THREE.Color(stop.theme.neonSecondary),
      new THREE.Color('#ffe680'),
    ];
    for (let i = 0; i < starCount; i++) {
      const theta = starRng() * Math.PI * 2;
      const phi = starRng() * Math.PI * 0.44;
      const r = 520;
      starPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPositions[i * 3 + 1] = Math.cos(phi) * r + 24;
      starPositions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
      const c = starPalette[i % starPalette.length];
      starColors[i * 3] = c.r;
      starColors[i * 3 + 1] = c.g;
      starColors[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 2.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    this.starsMesh = new THREE.Points(starGeo, starMat);
    world.add(this.starsMesh);

    // Course Scale & Zone Markers (2x Epic Extended Race Length!)
    this.courseLength = Math.round(stop.distanceMeters * 2.9);
    this.snatchStartZ = -this.courseLength * 0.4;
    this.snatchEndZ = -this.courseLength * 0.72;
    this.checkpointZs = [
      -this.courseLength * 0.25,
      -this.courseLength * 0.5,
      -this.courseLength * 0.75,
    ];
    this.checkpointNames = [
      `${stop.highway} MIDPOINT`,
      stop.snatchZoneName.toUpperCase(),
      `${stop.city.toUpperCase()} FINAL SPRINT`,
    ];

    // Endless Scrolling Neon Highway Deck
    const baseRoadTex = createRoadTexture(stop.theme.neonPrimary, stop.theme.neonSecondary, false);
    this.roadTexture = baseRoadTex.clone();
    this.roadTexture.needsUpdate = true;
    this.roadTexture.wrapS = THREE.RepeatWrapping;
    this.roadTexture.wrapT = THREE.RepeatWrapping;
    this.roadTexture.repeat.set(1, 30);

    const roadGeo = new THREE.PlaneGeometry(15.6, 520);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.roadTexture,
      roughness: 0.76,
      metalness: 0.08,
      emissive: new THREE.Color(stop.theme.neonPrimary),
      emissiveMap: this.roadTexture,
      emissiveIntensity: 0.14,
    });
    this.roadMesh = new THREE.Mesh(roadGeo, roadMat);
    this.roadMesh.position.set(0, 0, -180);
    world.add(this.roadMesh);

    // Outer Synthwave Grid Ground Plane
    this.sideGridTex = createNeonGridTexture(stop.theme.neonSecondary);
    const sideGeo = new THREE.PlaneGeometry(360, 520);
    sideGeo.rotateX(-Math.PI / 2);
    const sideMat = new THREE.MeshBasicMaterial({
      map: this.sideGridTex,
    });
    this.sideGroundMesh = new THREE.Mesh(sideGeo, sideMat);
    this.sideGroundMesh.position.set(0, -0.14, -180);
    world.add(this.sideGroundMesh);

    // Physical World-Space Snatch & Grab Heist Zone Plaza Road Deck (40%..72%)
    const snatchLen = Math.abs(this.snatchEndZ - this.snatchStartZ);
    const snatchBaseTex = createRoadTexture('#ff00aa', '#ffe600', true);
    this.snatchRoadTexture = snatchBaseTex.clone();
    this.snatchRoadTexture.needsUpdate = true;
    this.snatchRoadTexture.wrapS = THREE.RepeatWrapping;
    this.snatchRoadTexture.wrapT = THREE.RepeatWrapping;
    this.snatchRoadTexture.repeat.set(1, Math.max(8, Math.round(snatchLen / 18)));

    const snatchGeo = new THREE.PlaneGeometry(18.0, snatchLen);
    snatchGeo.rotateX(-Math.PI / 2);
    const snatchMat = new THREE.MeshStandardMaterial({
      map: this.snatchRoadTexture,
      roughness: 0.68,
      metalness: 0.10,
      emissive: new THREE.Color('#ffaa00'),
      emissiveMap: this.snatchRoadTexture,
      emissiveIntensity: 0.18,
    });
    this.snatchRoadMesh = new THREE.Mesh(snatchGeo, snatchMat);
    this.snatchRoadMesh.position.set(0, 0.03, (this.snatchStartZ + this.snatchEndZ) * 0.5);
    world.add(this.snatchRoadMesh);

    // Bustling Electric Neon Street-Festival Living World (crowds, traffic, sky-train, blimp, skyline)
    this.livingWorld = new LivingWorld(world, stop, this.isMobileDevice);

    // Pooled Highway Neon Streetlamps (recycled ahead of player)
    this.buildStreetLampPool(world, stop);

    // Pooled Roadside Landmark Scenery (recycled ahead of player)
    this.buildSceneryPool(world, stop);

    // Overhead Highway Gantries & Finish Arch
    this.buildGantriesAndFinish(world, stop);

    // Deterministic Course Features (Ramps, Coins, Barriers, Snatch Loot, Drones, Board Pickups, Rabid Fans)
    this.buildDeterministicCourse(world, stop, isReplay);

    // Player Pegman Rig
    this.playerRig = createPegmanRig({
      body: gear.body,
      hair: gear.hair,
      shades: gear.shades,
      jacket: gear.jacket,
      board: gear.board,
    });
    world.add(this.playerRig.group);

    // 3 Rival Pegman Racers (Live shared-link multiplayer friends replace rival slots!)
    this.rivals = [];
    const baseSeed = hashString(stop.id) % 50;
    const startX = [-4.2, 4.2, 0];
    const startZ = [-5.5, -8.0, -10.5];
    for (let i = 0; i < 3; i++) {
      const remoteMember = !isReplay ? this.mpRemoteMembers[i] : undefined;
      const rig = createRivalPegmanRig(baseSeed + i);
      let customRig: PegmanRig | undefined;

      if (remoteMember) {
        const memberGear = resolveEquippedGear(remoteMember.equipped);
        customRig = createPegmanRig({
          body: memberGear.body,
          hair: memberGear.hair,
          shades: memberGear.shades,
          jacket: memberGear.jacket,
          board: memberGear.board,
        });
        const tag = createPlayerNameTagSprite(remoteMember.name, '#00f5ff');
        tag.position.set(0, 2.55, 0);
        customRig.group.add(tag);
        customRig.group.position.set(startX[i], 0, startZ[i]);
        world.add(customRig.group);
      } else {
        rig.group.position.set(startX[i], 0, startZ[i]);
        world.add(rig.group);
      }

      this.rivals.push({
        id: i,
        x: startX[i],
        y: 0,
        z: startZ[i],
        vy: 0,
        vx: 0,
        speed: this.baseCruiseSpeed * (1.02 + i * 0.04),
        targetX: startX[i],
        laneTimer: 1.2 + i * 0.7,
        surgeTimer: 0,
        surgeCooldown: 2.2 + i * 1.5,
        hasBag: !remoteMember,
        snatchFlash: 0,
        heldItem: null,
        itemCooldown: 1.8 + i * 0.6,
        slowTimer: 0,
        remotePlayerId: remoteMember?.playerId,
        remoteName: remoteMember?.name,
        customRig,
        rig,
      });
    }

    // Pooled 3D Particle System, Shockwave Rings & Rival Lightning Tether
    this.initParticlesAndFx(world);
  }

  private buildStreetLampPool(world: THREE.Group, stop: RouteStop): void {
    this.lampPool = [];
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      metalness: 0.85,
      roughness: 0.3,
    });
    const lightMatL = new THREE.MeshBasicMaterial({ color: new THREE.Color(stop.theme.neonPrimary) });
    const lightMatR = new THREE.MeshBasicMaterial({ color: new THREE.Color(stop.theme.neonSecondary) });

    const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 7.6, 6);
    const armGeo = new THREE.BoxGeometry(2.4, 0.14, 0.16);
    const lampGeo = new THREE.BoxGeometry(1.5, 0.14, 0.24);

    const count = 9;
    const spacing = 44;
    for (let i = 0; i < count; i++) {
      const pair = new THREE.Group();
      for (const s of [-1, 1] as const) {
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(s * 9.5, 3.8, 0);
        pair.add(pole);

        const arm = new THREE.Mesh(armGeo, poleMat);
        arm.position.set(s * 8.4, 7.55, 0);
        pair.add(arm);

        const lamp = new THREE.Mesh(lampGeo, s < 0 ? lightMatL : lightMatR);
        lamp.position.set(s * 7.8, 7.42, 0);
        pair.add(lamp);
      }
      const z = -i * spacing + 20;
      pair.position.z = z;
      world.add(pair);
      this.lampPool.push({ group: pair, z });
    }
  }

  private buildSceneryPool(world: THREE.Group, stop: RouteStop): void {
    this.sceneryPool = [];
    const rng = createRng(hashString(stop.id + '_scenery'));
    const countPerSide = 8;
    const spacing = 48;

    const diverseStyles: LandmarkStyle[] = [
      stop.theme.landmarkStyle,
      'skyscrapers',
      'desert_mesa',
      'palm_beach',
      'pine_mountains',
      'neon_bridge',
      'aztec_plaza',
      'snow_peaks',
      'canyon',
    ];
    for (let i = 0; i < countPerSide; i++) {
      for (const side of [-1, 1] as const) {
        const chosenStyle =
          i % 2 === 0
            ? stop.theme.landmarkStyle
            : diverseStyles[(i * 2 + (side > 0 ? 1 : 0)) % diverseStyles.length];
        const mesh = createLandmarkScenery(
          chosenStyle,
          stop.theme.neonPrimary,
          stop.theme.neonSecondary,
          side
        );
        const z = -i * spacing + (side === 1 ? -14 : 0) + 16;
        const xOffset = 27.5 + rng() * 6.5;
        const scale = 0.86 + rng() * 0.42;
        mesh.scale.setScalar(scale);
        mesh.position.set(side * xOffset, 0, z);
        world.add(mesh);
        this.sceneryPool.push({ side, mesh, z });
      }
    }
  }

  private buildGantriesAndFinish(world: THREE.Group, stop: RouteStop): void {
    this.tunnelRings = [];
    this.sprintFlames = [];

    const startGantry = createGantryMesh(
      stop.city.toUpperCase(),
      `START • ${stop.name.toUpperCase()}`,
      stop.highway,
      stop.theme.neonPrimary
    );
    startGantry.position.set(0, 0, -18);
    world.add(startGantry);

    // Zone 2 Cyber Light-Tunnel Section (24%..40%) + Zone Banner
    const tunnelStartZ = -this.courseLength * 0.24;
    const tunnelEndZ = -this.courseLength * 0.4;
    const tunnelLen = Math.max(120, Math.abs(tunnelEndZ - tunnelStartZ));
    const zone2Banner = createZoneBannerGantryMesh(
      2,
      'CYBER LIGHT-TUNNEL',
      'HYPER BOOST RAMPS & GRIND CORRIDOR',
      stop.theme.neonPrimary
    );
    zone2Banner.position.set(0, 0, tunnelStartZ + 8);
    world.add(zone2Banner);

    const lightTunnel = createLightTunnelSectionMesh(
      tunnelLen,
      stop.theme.neonPrimary,
      stop.theme.neonSecondary
    );
    lightTunnel.position.set(0, 0, (tunnelStartZ + tunnelEndZ) * 0.5);
    world.add(lightTunnel);
    const tRings = lightTunnel.userData.rings as THREE.Mesh[] | undefined;
    if (tRings) this.tunnelRings.push(...tRings);

    // Scenic Open-Sky Tunnels (9%..14% Overpass Tunnel + 61%..67% Canyon Arch Tunnel)
    const scenicTunnelSpecs = [
      { startFrac: 0.09, endFrac: 0.14, wall: '#1e293b', accent: stop.theme.neonPrimary },
      { startFrac: 0.61, endFrac: 0.67, wall: '#2e1f3d', accent: stop.theme.neonSecondary },
    ];
    for (const stSpec of scenicTunnelSpecs) {
      const sStart = -this.courseLength * stSpec.startFrac;
      const sEnd = -this.courseLength * stSpec.endFrac;
      const sLen = Math.max(70, Math.abs(sEnd - sStart));
      const sTunnel = createScenicTunnelMesh(sLen, stSpec.wall, stSpec.accent);
      sTunnel.position.set(0, 0, (sStart + sEnd) * 0.5);
      world.add(sTunnel);
    }

    // Checkpoint 1 (25%)
    const cp1 = createGantryMesh(
      'CHECKPOINT 1',
      `${stop.highway} TURBO EXPRESS`,
      stop.highway,
      stop.theme.neonPrimary
    );
    cp1.position.set(0, 0, this.checkpointZs[0]);
    world.add(cp1);

    // Zone 3: Snatch & Grab Entry (40%)
    const zone3Banner = createZoneBannerGantryMesh(
      3,
      'SNATCH & GRAB PLAZA',
      stop.snatchZoneName.toUpperCase(),
      '#ffd426'
    );
    zone3Banner.position.set(0, 0, this.snatchStartZ);
    world.add(zone3Banner);

    // Checkpoint 2 (50%)
    const cp2 = createGantryMesh(
      'CHECKPOINT 2 • HEIST',
      `SNATCH THE ${stop.relicName.toUpperCase()}`,
      'RELIC',
      '#ff00aa'
    );
    cp2.position.set(0, 0, this.checkpointZs[1]);
    world.add(cp2);

    // Zone 4: Final Overdrive Stadium (72%..100%) + Flame-Jet Pillars
    const zone4Banner = createZoneBannerGantryMesh(
      4,
      'FINAL OVERDRIVE STADIUM',
      `FULL SPEED TO ${stop.city.toUpperCase()} FINISH!`,
      '#ff1f8f'
    );
    zone4Banner.position.set(0, 0, this.snatchEndZ);
    world.add(zone4Banner);

    for (let pz = Math.round(this.snatchEndZ) - 28; pz > -(this.courseLength - 36); pz -= 44) {
      const pillar = createFinalSprintFlamePillarMesh(stop.theme.neonPrimary, stop.theme.neonSecondary);
      pillar.position.set(0, 0, pz);
      world.add(pillar);
      const fl = pillar.userData.flames as THREE.Mesh[] | undefined;
      if (fl) this.sprintFlames.push(...fl);
    }

    // Checkpoint 3 (75%)
    const cp3 = createGantryMesh(
      'FINAL CHECKPOINT',
      'MEGA SPRINT TO FINISH!',
      stop.highway,
      '#39ff14'
    );
    cp3.position.set(0, 0, this.checkpointZs[2]);
    world.add(cp3);

    // Massive Finish Arch (100%)
    const finishArch = createFinishArchMesh(stop.name, stop.theme.neonSecondary);
    finishArch.position.set(0, 0, -this.courseLength);
    world.add(finishArch);
  }

  private buildDeterministicCourse(world: THREE.Group, stop: RouteStop, isReplay: boolean): void {
    this.ramps = [];
    this.sidetracks = [];
    this.wallBuildings = [];
    this.specialPrizes = [];
    this.coins = [];
    this.loots = [];
    this.boardPickups = [];
    this.rabidFans = [];
    this.barriers = [];
    this.drones = [];
    this.trafficVehicles = [];

    const rng = createRng(hashString(`${stop.id}_${stop.code}_${stop.tourOrder}_course`));
    const lanes = [-4.2, 0, 4.2];

    const addCoin = (x: number, y: number, z: number) => {
      const mesh = createCoinMesh();
      mesh.position.set(x, y, z);
      world.add(mesh);
      this.coins.push({ x, y, z, collected: false, mesh, phase: rng() * Math.PI * 2 });
    };

    const addRamp = (type: RampType, x: number, z: number) => {
      const mesh =
        type === 'huge_boost'
          ? createHugeBoostRampMesh(stop.theme.neonPrimary, stop.theme.neonSecondary)
          : createRampMesh(type);
      mesh.position.set(x, 0, z);
      world.add(mesh);
      const dims: Record<RampType, { w: number; l: number; h: number }> = {
        kicker: { w: 3.1, l: 5.2, h: 1.38 },
        mega: { w: 3.9, l: 7.4, h: 2.45 },
        huge_boost: { w: 5.6, l: 16.0, h: 3.8 },
        grind: { w: 1.35, l: 9.0, h: 1.24 },
        boost: { w: 2.9, l: 5.6, h: 0.1 },
      };
      const d = dims[type];

      let skyRings: SkyRingData[] | undefined;
      if (type === 'huge_boost') {
        const ringMeshes = (mesh.userData.skyRings as THREE.Mesh[] | undefined) ?? [];
        const localCoords = [
          { y: 6.5, z: -16 },
          { y: 11.0, z: -32 },
          { y: 9.5, z: -48 },
        ];
        skyRings = ringMeshes.map((rm, idx) => {
          const lc = localCoords[idx] ?? { y: 8.5, z: -16 - idx * 16 };
          return {
            mesh: rm,
            worldX: x,
            worldY: lc.y,
            worldZ: z + lc.z,
            collected: false,
          };
        });
      }

      this.ramps.push({
        type,
        x,
        z,
        width: d.w,
        length: d.l,
        height: d.h,
        triggered: false,
        mesh,
        skyRings,
      });

      // Place juicy coin guides matching each ramp type
      if (type === 'kicker') {
        for (let k = 0; k < 5; k++) {
          const t = k / 4;
          const cz = z - 4.5 - k * 3.8;
          const cy = 2.0 + Math.sin(t * Math.PI) * 3.2;
          addCoin(x, cy, cz);
        }
      } else if (type === 'mega') {
        for (let k = 0; k < 7; k++) {
          const t = k / 6;
          const cz = z - 6.0 - k * 4.6;
          const cy = 3.2 + Math.sin(t * Math.PI) * 6.4;
          addCoin(x, cy, cz);
        }
      } else if (type === 'huge_boost') {
        for (let k = 0; k < 10; k++) {
          const t = k / 9;
          const cz = z - 10.0 - k * 5.2;
          const cy = 4.6 + Math.sin(t * Math.PI) * 7.2;
          addCoin(x, cy, cz);
        }
      } else if (type === 'grind') {
        for (let k = -2; k <= 2; k++) {
          addCoin(x, 2.05, z + k * 2.0);
        }
      } else if (type === 'boost') {
        for (let k = 0; k < 4; k++) {
          addCoin(x, 0.85, z - 4.5 - k * 3.2);
        }
      }
    };

    // Guaranteed opening kicker & 6 Colossal Huge Boost Ramps with Sky Rings across the 2x course!
    addRamp('kicker', 0, -64);
    const hugeRampZs = [
      -Math.round(this.courseLength * 0.09),
      -Math.round(this.courseLength * 0.26),
      -Math.round(this.courseLength * 0.42),
      -Math.round(this.courseLength * 0.6),
      -Math.round(this.courseLength * 0.78),
      -Math.round(this.courseLength * 0.91),
    ];
    for (const hrz of hugeRampZs) {
      addRamp('huge_boost', 0, hrz);
    }

    // 10 Diverse WALL-RUN WALLS (cyber glass, graffiti brick, canyon rock, neon billboard, crystal ice!)
    const wallSpecs: Array<{ frac: number; side: -1 | 1; len: number; style: WallRunStyle }> = [
      { frac: 0.04, side: 1, len: 96, style: 'cyber_glass' },
      { frac: 0.13, side: -1, len: 108, style: 'graffiti_brick' },
      { frac: 0.22, side: 1, len: 112, style: 'neon_billboard' },
      { frac: 0.31, side: -1, len: 104, style: 'canyon_rock' },
      { frac: 0.40, side: 1, len: 114, style: 'crystal_ice' },
      { frac: 0.49, side: -1, len: 100, style: 'graffiti_brick' },
      { frac: 0.59, side: 1, len: 116, style: 'cyber_glass' },
      { frac: 0.69, side: -1, len: 108, style: 'canyon_rock' },
      { frac: 0.78, side: 1, len: 110, style: 'neon_billboard' },
      { frac: 0.90, side: -1, len: 114, style: 'crystal_ice' },
    ];
    for (const ws of wallSpecs) {
      const wbLen = ws.len;
      const centerZ = -Math.round(this.courseLength * ws.frac);
      const startZ = centerZ + wbLen * 0.5;
      const endZ = centerZ - wbLen * 0.5;
      const wbMesh = createWallRunBuildingMesh(
        ws.side,
        wbLen,
        stop.theme.neonPrimary,
        stop.theme.neonSecondary,
        ws.style
      );
      wbMesh.position.set(0, 0, centerZ);
      world.add(wbMesh);
      this.wallBuildings.push({
        side: ws.side,
        centerZ,
        length: wbLen,
        startZ,
        endZ,
        entered: false,
        launched: false,
        mesh: wbMesh,
      });

      // Juicy golden Wall-Run Coin Ribbon stuck right along the skyscraper glass wall!
      for (let c = 0; c < 14; c++) {
        const cz = startZ - 20 - c * 5.8;
        addCoin(ws.side * 6.8, 5.5, cz);
      }
    }

    // 6 Duck-Off Bonus Sidetracks with Quick Reconnects, Double Coin Ribbons, Extra Boards & Special Prizes!
    const sidetrackSpecs: Array<{ frac: number; side: -1 | 1; label: string; color: string }> = [
      { frac: 0.14, side: 1, label: 'COIN VAULT RUN', color: '#ffd426' },
      { frac: 0.3, side: -1, label: 'SKYWAY BONUS', color: '#00f0ff' },
      { frac: 0.48, side: 1, label: 'SECRET HEIST LANE', color: '#ff2a85' },
      { frac: 0.65, side: -1, label: 'NEON VAULT DASH', color: '#ffd426' },
      { frac: 0.81, side: 1, label: 'JACKPOT EXPRESS', color: '#00f0ff' },
      { frac: 0.94, side: -1, label: 'FINAL BONUS RUN', color: '#ff2a85' },
    ];
    const equippedBoardForSide = this.resolvedGear?.board ?? TRAFFIC_SIGN_BOARDS[0];
    for (let sIdx = 0; sIdx < sidetrackSpecs.length; sIdx++) {
      const sp = sidetrackSpecs[sIdx];
      const stLen = 152;
      const centerZ = -Math.round(this.courseLength * sp.frac);
      const startZ = centerZ + stLen * 0.5;
      const endZ = centerZ - stLen * 0.5;
      const stMesh = createSidetrackMesh(sp.side, stLen, sp.color, sp.label);
      stMesh.position.set(0, 0, centerZ);
      world.add(stMesh);
      this.sidetracks.push({
        side: sp.side,
        centerZ,
        length: stLen,
        startZ,
        endZ,
        entered: false,
        reconnected: false,
        mesh: stMesh,
      });

      const trackX = sp.side * 12.8;
      // Double golden coin ribbon down the bonus sidetrack (18 coins -> euphoric escalating coin chimes!)
      for (let c = 0; c < 18; c++) {
        const cz = startZ - 26 - c * 5.6;
        const offsetX = c % 2 === 0 ? -1.05 : 1.05;
        addCoin(trackX + offsetX, 1.05, cz);
      }
      // 2 Special Jackpot Prize Vaults on each sidetrack!
      for (const pOffset of [-18, 22]) {
        const pz = centerZ + pOffset;
        const pMesh = createSpecialPrizeMesh();
        pMesh.position.set(trackX, 0, pz);
        world.add(pMesh);
        this.specialPrizes.push({
          x: trackX,
          y: 1.65,
          z: pz,
          collected: false,
          mesh: pMesh,
          phase: sIdx * 1.4 + pOffset * 0.1,
        });
      }
      // Bonus high-value Traffic-Sign Board pickup right in the middle of the sidetrack!
      const bSpec = TRAFFIC_SIGN_BOARDS[(sIdx * 5 + 2) % TRAFFIC_SIGN_BOARDS.length] ?? equippedBoardForSide;
      const bpMesh = createBoardPickupMesh(bSpec);
      const sideSpecial: SpecialBoardType =
        sIdx % 3 === 0 ? 'jet' : sIdx % 3 === 1 ? 'glide' : 'speed';
      const sideCount = 3 + ((sIdx * 3) % 7); // 3..9 boards!
      const sideBadgeText =
        sideSpecial === 'jet'
          ? `🚀 JET +${sideCount}`
          : sideSpecial === 'glide'
            ? `🪂 GLIDE +${sideCount}`
            : `⚡ SPEED +${sideCount}`;
      const sideBadgeColor =
        sideSpecial === 'jet' ? '#ff6a00' : sideSpecial === 'glide' ? '#00f5ff' : '#ffe600';
      const sideBadge = createBoardBadgeSprite(sideBadgeText, sideBadgeColor);
      sideBadge.position.set(0, 2.7, 0);
      bpMesh.add(sideBadge);
      bpMesh.position.set(trackX, 0, centerZ + 4);
      world.add(bpMesh);
      this.boardPickups.push({
        x: trackX,
        y: 1.32,
        z: centerZ + 4,
        collected: false,
        mesh: bpMesh,
        phase: sIdx * 2.1,
        neonGlow: sideBadgeColor,
        boardCount: sideCount,
        specialType: sideSpecial,
      });
    }

    // 4 Scenic Rolling 3-Lane Highway Hills (smooth cosine crests, clear of tunnels & buses!)
    const hillSpecs = [
      { frac: 0.18, len: 78, peak: 3.6 },
      { frac: 0.45, len: 82, peak: 4.1 },
      { frac: 0.75, len: 76, peak: 3.8 },
      { frac: 0.87, len: 72, peak: 3.4 },
    ];
    for (let hi = 0; hi < hillSpecs.length; hi++) {
      const hs = hillSpecs[hi];
      const hz = -this.courseLength * hs.frac;
      const hMesh = createHighwayHillMesh(hs.len, hs.peak, stop.theme.neonPrimary, stop.theme.neonSecondary);
      hMesh.position.set(0, 0, hz);
      world.add(hMesh);
      this.highwayHills.push({ z: hz, length: hs.len, peakHeight: hs.peak, mesh: hMesh });

      // Golden coin arc curving smoothly over the hill crest!
      const coinLaneX = lanes[hi % 3];
      for (let k = 0; k < 7; k++) {
        const u = (k + 1) / 8;
        const cz = hz + hs.len * 0.5 - u * hs.len;
        const cy = hs.peak * 0.5 * (1 - Math.cos(2 * Math.PI * u)) + 0.9;
        addCoin(coinLaneX, cy, cz);
      }
    }

    // 3 Subway-Surfers style Metro Bus Clusters (7 buses total — hop on & between roofs!)
    if (!isReplay) {
      const busClusters: Array<{ frac: number; buses: Array<{ lane: -1 | 0 | 1; dz: number; ramp: boolean; color: string }> }> = [
        {
          frac: 0.06,
          buses: [
            { lane: 0, dz: 0, ramp: true, color: '#2563eb' },
            { lane: 1, dz: -16, ramp: false, color: '#0ea5e9' },
          ],
        },
        {
          frac: 0.52,
          buses: [
            { lane: -1, dz: 0, ramp: true, color: '#e11d48' },
            { lane: 0, dz: -15, ramp: false, color: '#f59e0b' },
            { lane: 1, dz: -30, ramp: false, color: '#10b981' },
          ],
        },
        {
          frac: 0.81,
          buses: [
            { lane: 1, dz: 0, ramp: true, color: '#7c3aed' },
            { lane: 0, dz: -16, ramp: false, color: '#06b6d4' },
          ],
        },
      ];
      let nextBusId = 1;
      for (const cl of busClusters) {
        const baseZ = -this.courseLength * cl.frac;
        for (const bs of cl.buses) {
          const bx = lanes[bs.lane + 1];
          const bz = baseZ + bs.dz;
          const built = createSubwayBusMesh(bs.color, stop.theme.neonPrimary, bs.ramp, 18.0);
          built.group.position.set(bx, 0, bz);
          world.add(built.group);
          this.subwayBuses.push({
            id: nextBusId++,
            lane: bs.lane,
            x: bx,
            z: bz,
            width: built.width,
            length: built.length,
            roofY: built.roofY,
            rampLength: built.rampLength,
            hitCooldown: 0,
            blasted: false,
            mesh: built.group,
          });
          // Row of rooftop coins rewarding bus hopping!
          for (let c = -2; c <= 2; c++) {
            addCoin(bx, built.roofY + 0.9, bz + c * 3.1);
          }
        }
      }
    }

    // Procedural track segments every 44..56 units
    let cursorZ = -118;
    let featureIndex = 0;
    const endCursor = -(this.courseLength - 95);

    while (cursorZ > endCursor) {
      // Keep procedural ramps/barriers cleanly clear of hills & bus clusters!
      const nearHillOrBus =
        this.highwayHills.some((h) => Math.abs(cursorZ - h.z) < h.length * 0.55 + 14) ||
        this.subwayBuses.some((b) => Math.abs(cursorZ - b.z) < b.length * 0.5 + b.rampLength + 18);
      if (nearHillOrBus) {
        cursorZ -= 40;
        continue;
      }
      const inSnatch = cursorZ <= this.snatchStartZ && cursorZ >= this.snatchEndZ;
      const laneIdx = Math.floor(rng() * 3);
      const laneX = lanes[laneIdx];

      // Skip directly overlapping the guaranteed finale mega ramp
      if (Math.abs(cursorZ - -Math.round(this.courseLength * 0.84)) < 48) {
        cursorZ -= 46;
        continue;
      }

      // Choose feature type
      const roll = rng();
      let type: RampType;
      if (featureIndex % 5 === 2) {
        type = 'mega';
      } else if (roll < 0.36) {
        type = 'kicker';
      } else if (roll < 0.64) {
        type = 'grind';
      } else if (roll < 0.88) {
        type = 'boost';
      } else {
        type = 'mega';
      }

      addRamp(type, laneX, cursorZ);

      // Optional barrier in a DIFFERENT lane (never blocking the ramp!)
      const barrierChance = inSnatch ? 0.24 : 0.27 + stop.difficulty * 0.04;
      if (!isReplay && rng() < barrierChance) {
        const otherLaneIdx = (laneIdx + 1 + Math.floor(rng() * 2)) % 3;
        const bx = lanes[otherLaneIdx];
        const bz = cursorZ + (rng() * 14 - 7);
        const bMesh = createBarrierMesh();
        bMesh.position.set(bx, 0, bz);
        world.add(bMesh);
        this.barriers.push({ x: bx, z: bz, hit: false, mesh: bMesh });
      }

      // Slalom ground coin trail between segments
      if (rng() < 0.72) {
        const coinLane = lanes[(laneIdx + 1) % 3];
        for (let c = 0; c < 4; c++) {
          addCoin(coinLane, 0.8, cursorZ - 16 - c * 4.2);
        }
      }

      cursorZ -= 44 + Math.floor(rng() * 16);
      featureIndex++;
    }

    // ── SNATCH & GRAB HEIST ZONE CONTENT (40%..72%) ─────────────────────────
    const snatchLen = Math.abs(this.snatchEndZ - this.snatchStartZ);

    // 1. Golden State Relic Vault (guaranteed at ~56%!)
    const relicZ = this.snatchStartZ - snatchLen * 0.5;
    const relicX = (rng() < 0.5 ? -1 : 1) * 2.2;
    const relicMesh = createLootCrateMesh('relic');
    relicMesh.position.set(relicX, 0.35, relicZ);
    // Add towering golden sky-beacon column so player spots the Relic immediately!
    const beaconGeo = new THREE.CylinderGeometry(0.45, 1.35, 16, 12, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xffd700,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 8;
    relicMesh.add(beacon);
    world.add(relicMesh);
    this.loots.push({
      rarity: 'relic',
      x: relicX,
      y: 1.2,
      z: relicZ,
      collected: false,
      mesh: relicMesh,
      phase: 0,
    });

    // 2. Cash & Gear Loot Crates packed cleanly in the 3 lanes through the 2x Snatch & Grab plaza
    const lootSlots = 18;
    for (let i = 0; i < lootSlots; i++) {
      const t = (i + 0.5) / lootSlots;
      const lz = this.snatchStartZ - t * snatchLen;
      if (Math.abs(lz - relicZ) < 18) continue;

      const isGear = i % 4 === 1;
      const rarity: 'cash' | 'gear' = isGear ? 'gear' : 'cash';
      const lx = lanes[Math.floor(rng() * 3)];
      const mesh = createLootCrateMesh(rarity);
      mesh.position.set(lx, 0.1, lz);
      world.add(mesh);
      this.loots.push({
        rarity,
        x: lx,
        y: 0.9,
        z: lz,
        collected: false,
        mesh,
        phase: rng() * Math.PI * 2,
      });
    }

    // 3. Patrolling Security Drones with sweeping crimson spotlight cones
    const droneCount = Math.max(3, Math.round((6 + stop.difficulty) * 0.6));
    for (let i = 0; i < droneCount; i++) {
      const t = (i + 0.65) / (droneCount + 0.3);
      const dz = this.snatchStartZ - t * snatchLen;
      if (Math.abs(dz - relicZ) < 12) continue;

      const baseX = (i % 2 === 0 ? -1 : 1) * 1.4;
      const range = 4.2 + rng() * 1.6;
      const speed = 1.4 + stop.difficulty * 0.22 + rng() * 0.5;
      const phase = rng() * Math.PI * 2;

      const mesh = createDroneMesh();
      mesh.position.set(baseX, 3.85, dz);
      world.add(mesh);
      this.drones.push({
        baseX,
        x: baseX,
        y: 3.85,
        z: dz,
        range,
        speed,
        phase,
        hitCooldown: 0,
        mesh,
      });
    }

    // 4. 20 Numbered (+1 to +9) & Special (🚀 JET / 🪂 GLIDE / ⚡ SPEED) Traffic-Sign Board Pickups!
    const pickupCount = 20;
    const pickupStartZ = -48;
    const pickupEndZ = -this.courseLength + 120;
    const equippedBoard = this.resolvedGear?.board ?? TRAFFIC_SIGN_BOARDS[0];
    const pickupBaseSeed = hashString(stop.id + '_boards');
    for (let i = 0; i < pickupCount; i++) {
      const t = pickupCount > 1 ? i / (pickupCount - 1) : 0;
      const bz = lerp(pickupStartZ, pickupEndZ, t);
      const laneX = lanes[(i + Math.floor(rng() * 3)) % lanes.length];
      const boardSpec =
        i % 3 === 0
          ? equippedBoard
          : TRAFFIC_SIGN_BOARDS[(pickupBaseSeed + i) % TRAFFIC_SIGN_BOARDS.length];

      // Vary surfboard prize counts from 1 to 9 boards, plus special Jet / Glide / Speed boards!
      const boardCount = 1 + ((pickupBaseSeed + i * 7 + Math.floor(rng() * 9)) % 9);
      let specialType: SpecialBoardType = 'normal';
      if (i % 6 === 2) specialType = 'jet';
      else if (i % 6 === 4) specialType = 'glide';
      else if (i % 6 === 5) specialType = 'speed';

      const mesh = createBoardPickupMesh(boardSpec);
      const badgeColor =
        specialType === 'jet'
          ? '#ff6a00'
          : specialType === 'glide'
            ? '#00f5ff'
            : specialType === 'speed'
              ? '#ffe600'
              : '#00ff88';
      const badgeLabel =
        specialType === 'jet'
          ? `🚀 JET +${boardCount}`
          : specialType === 'glide'
            ? `🪂 GLIDE +${boardCount}`
            : specialType === 'speed'
              ? `⚡ SPEED +${boardCount}`
              : `🪧 +${boardCount}`;
      const badge = createBoardBadgeSprite(badgeLabel, badgeColor);
      badge.position.set(0, 2.7, 0);
      mesh.add(badge);

      mesh.position.set(laneX, 0, bz);
      world.add(mesh);
      this.boardPickups.push({
        x: laneX,
        y: 1.32,
        z: bz,
        collected: false,
        mesh,
        phase: i * 0.95,
        neonGlow: badgeColor,
        boardCount,
        specialType,
      });
    }

    // 4b. 26 Same-Lane Throw Forward / Drop Behind Attack Pickups (starts early at 42m!)
    this.trackItems = [];
    this.projectiles = [];
    this.droppedHazards = [];
    const itemTypes: TrackItemType[] = ['shock_sign', 'traffic_cone', 'oil_slick'];
    const itemCount = 14;
    for (let i = 0; i < itemCount; i++) {
      const t = (i + 0.25) / itemCount;
      const iz = lerp(-42, -this.courseLength + 130, t);
      const laneIdx = (i + 1 + Math.floor(rng() * 3)) % 3;
      const lane = (laneIdx - 1) as -1 | 0 | 1;
      const ix = lanes[laneIdx];
      const itemType = itemTypes[(pickupBaseSeed + i) % itemTypes.length];
      const mesh = createTrackItemPickupMesh(itemType);
      mesh.position.set(ix, 0, iz);
      world.add(mesh);
      this.trackItems.push({
        x: ix,
        y: 1.25,
        z: iz,
        lane,
        type: itemType,
        collected: false,
        phase: i * 1.15,
        mesh,
      });
    }

    // 4c. Moderate Moving Highway Traffic (14 well-spaced vehicles for movement & excitement — never overcrowding!)
    if (!isReplay) {
      const variants: TrafficCarVariant[] = ['coupe', 'taxi', 'suv', 'truck'];
      const carColors = ['#e11d48', '#2563eb', '#f59e0b', '#10b981', '#8b5cf6', '#f97316', '#06b6d4'];
      const trafficCount = 8;
      for (let i = 0; i < trafficCount; i++) {
        const t = (i + 0.55) / (trafficCount + 0.25);
        const tz = lerp(-125, -this.courseLength + 140, t);
        let laneIdx = (pickupBaseSeed + i * 2 + Math.floor(rng() * 3)) % 3;
        // Shift lane if close to a ramp in that lane so traffic never blocks a ramp takeoff!
        for (let tries = 0; tries < 3; tries++) {
          const candX = lanes[laneIdx];
          const hitsRampOrBus =
            this.ramps.some((rm) => Math.abs(rm.x - candX) < 2.2 && Math.abs(rm.z - tz) < 26) ||
            this.subwayBuses.some((b) => Math.abs(b.x - candX) < 2.4 && Math.abs(b.z - tz) < 28);
          if (!hitsRampOrBus) break;
          laneIdx = (laneIdx + 1) % 3;
        }
        const lane = (laneIdx - 1) as -1 | 0 | 1;
        const tx = lanes[laneIdx];
        const variant = variants[(pickupBaseSeed + i) % variants.length];
        const oncoming = i % 4 === 2; // ~25% thrilling oncoming headlights, ~75% cruising forward
        const bodyCol = carColors[(pickupBaseSeed + i * 3) % carColors.length];
        const accentCol = oncoming ? '#ff1e42' : stop.theme.neonPrimary;
        const built = createTrafficCarMesh(variant, bodyCol, accentCol, oncoming);
        built.group.position.set(tx, 0, tz);
        world.add(built.group);
        this.trafficVehicles.push({
          lane,
          x: tx,
          z: tz,
          dir: oncoming ? 1 : -1,
          speed: oncoming ? 15 + rng() * 6 : 16 + rng() * 9,
          width: built.width,
          length: built.length,
          roofY: built.roofY,
          hitCooldown: 0,
          blasted: false,
          mesh: built.group,
        });
      }
    }

    // 5. 10 Occasional Rabid Super-Fans waiting behind the guardrails to vault onto the 2x highway!
    const fanFractions = [0.12, 0.3, 0.5, 0.68, 0.87];
    const fanBaseSeed = hashString(stop.id + '_rabid_fans');
    for (let i = 0; i < fanFractions.length; i++) {
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const fx = side * 9.8;
      const fz = -this.courseLength * fanFractions[i];
      const rig = createRabidFanRig(fanBaseSeed + i);
      rig.group.position.set(fx, 0, fz);
      rig.group.rotation.y = side < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
      world.add(rig.group);
      this.rabidFans.push({
        side,
        x: fx,
        y: 0,
        z: fz,
        state: 'waiting',
        stateTimer: 0,
        rig,
      });
    }
  }

  private createHologramScanlineTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 64, 128);
      for (let y = 0; y < 128; y += 4) {
        const bright = y % 8 === 0;
        ctx.fillStyle = bright ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.38)';
        ctx.fillRect(0, y, 64, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 3);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private resolveCharacterTrailColor(): string {
    const g = this.resolvedGear;
    if (!g) return '#f8fafc';
    // Match whichever color the character currently is (never alters avatar color)
    if (g.jacket?.primaryColor && g.jacket.primaryColor !== '#f5f7fb') {
      return g.jacket.primaryColor;
    }
    if (g.body?.color && g.body.id !== 'maps_yellow') {
      return g.body.color;
    }
    return g.jacket?.primaryColor || g.body?.color || '#f8fafc';
  }

  private initShadowTrail(world: THREE.Group): void {
    const maxPts = 96;
    const pos = new Float32Array(maxPts * 2 * 3);
    const col = new Float32Array(maxPts * 2 * 4);
    const indices: number[] = [];
    for (let i = 0; i < maxPts - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    this.shadowTrailColor.set(this.resolveCharacterTrailColor());
    this.holoScanTex = this.createHologramScanlineTexture();

    // Visible short fading holographic streak laid FLAT on the ground behind Stackman
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    world.add(mesh);

    // Direct 3D Shadow Copies cloned from playerRig.bodyRoot and LAID FLAT ON THE GROUND!
    const ghostCount = this.isMobileDevice ? 4 : 6;
    this.shadowTrailGhosts = [];
    for (let i = 0; i < ghostCount; i++) {
      const gMat = new THREE.MeshBasicMaterial({
        map: this.holoScanTex,
        color: this.shadowTrailColor.clone(),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      // Outer wrapper positions on ground & aligns with wall-run tilt
      const wrapper = new THREE.Group();
      // Inner flatHolder squashes vertical depth onto the asphalt plane
      const flatHolder = new THREE.Group();
      flatHolder.scale.set(1.04, 0.045, 1.08);
      if (this.playerRig?.bodyRoot) {
        const clone = this.playerRig.bodyRoot.clone(true);
        const toRemove: THREE.Object3D[] = [];
        clone.traverse((obj) => {
          if (obj instanceof THREE.Light || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
            toRemove.push(obj);
          } else if (obj instanceof THREE.Mesh) {
            obj.material = gMat;
            obj.castShadow = false;
            obj.receiveShadow = false;
          }
        });
        for (const rm of toRemove) {
          rm.parent?.remove(rm);
        }
        // Lay direct character shadow copy flat along +Z on the ground!
        clone.position.set(0, 0, 0.72);
        clone.rotation.set(Math.PI / 2, 0, 0);
        flatHolder.add(clone);
      }
      wrapper.add(flatHolder);

      wrapper.visible = false;
      wrapper.frustumCulled = false;
      world.add(wrapper);
      this.shadowTrailGhosts.push({ group: wrapper, mat: gMat });
    }

    this.shadowTrailMesh = mesh;
    this.shadowTrailPos = pos;
    this.shadowTrailCol = col;
    this.trailSamples = [];
  }

  private updateShadowTrail(): void {
    if (!this.shadowTrailMesh || !this.shadowTrailPos || !this.shadowTrailCol) return;
    const now = this.worldTime;
    const maxPts = 96;
    const trailDuration = 0.65; // Crisp, visible short ground streak that fades smoothly!

    if (this.holoScanTex) {
      this.holoScanTex.offset.y = (now * 2.2) % 1;
    }

    // Spawn crisp foot-slide sparks under the planted foot when one-foot lane-sliding on foot!
    if (
      !this.boardActive &&
      !this.airborne &&
      !this.activeWallRun &&
      this.activeAnim === 'run' &&
      Math.abs(this.boardTilt) > 0.22 &&
      !this.isMobileDevice &&
      Math.random() < 0.45
    ) {
      const footOffsetX = this.boardTilt > 0 ? 0.18 : -0.18;
      this.spawnParticle(
        this.px + footOffsetX,
        this.py + 0.08,
        this.pz + 0.12,
        -this.boardTilt * 2.4,
        1.1,
        3.2,
        0.16,
        0.24,
        0,
        this.shadowTrailColor.getStyle()
      );
    }

    const br = this.playerRig?.bodyRoot;
    const last = this.trailSamples[this.trailSamples.length - 1];
    if (
      !last ||
      now - last.t >= 0.012 ||
      Math.hypot(this.px - last.x, this.py - last.y, this.pz - last.z) >= 0.25
    ) {
      // Project shadow hologram cleanly onto the ground / hill / bus roof / wall!
      const groundY = this.activeWallRun
        ? this.py
        : Math.max(this.getHillHeightAt(this.pz), this.py < 3.4 ? Math.min(this.py, 2.65) : 0);
      this.trailSamples.push({
        x: this.px,
        y: groundY,
        z: this.pz,
        tilt: this.wallRunTilt,
        rotX: br ? br.rotation.x : 0,
        rotY: br ? br.rotation.y : 0,
        rotZ: br ? br.rotation.z : 0,
        bodyY: br ? br.position.y : 0.9,
        t: now,
      });
    }

    while (this.trailSamples.length > 0 && now - this.trailSamples[0].t > trailDuration) {
      this.trailSamples.shift();
    }
    while (this.trailSamples.length > maxPts) {
      this.trailSamples.shift();
    }

    const n = this.trailSamples.length;
    const geo = this.shadowTrailMesh.geometry;
    if (n < 2) {
      geo.setDrawRange(0, 0);
      for (const gh of this.shadowTrailGhosts) gh.group.visible = false;
      return;
    }

    const pos = this.shadowTrailPos;
    const col = this.shadowTrailCol;
    const r = this.shadowTrailColor.r;
    const g = this.shadowTrailColor.g;
    const b = this.shadowTrailColor.b;

    // Flat ground-hugging short fading holographic streak connecting the laid-flat clones
    for (let i = 0; i < n; i++) {
      const s = this.trailSamples[i];
      const age = clamp((now - s.t) / trailDuration, 0, 1);
      const life = 1 - age;
      const alpha = life * life * 0.68;
      const halfW = 0.62 * (0.28 + 0.72 * life);
      const sideX = Math.cos(s.tilt) * halfW;
      const sideY = Math.sin(s.tilt) * halfW;
      const yBase = s.y + 0.06;

      const v0 = i * 2;
      const v1 = v0 + 1;
      pos[v0 * 3] = s.x - sideX;
      pos[v0 * 3 + 1] = yBase - sideY;
      pos[v0 * 3 + 2] = s.z + 0.22;

      pos[v1 * 3] = s.x + sideX;
      pos[v1 * 3 + 1] = yBase + sideY;
      pos[v1 * 3 + 2] = s.z + 0.22;

      col[v0 * 4] = r;
      col[v0 * 4 + 1] = g;
      col[v0 * 4 + 2] = b;
      col[v0 * 4 + 3] = alpha;

      col[v1 * 4] = r;
      col[v1 * 4 + 1] = g;
      col[v1 * 4 + 2] = b;
      col[v1 * 4 + 3] = alpha;
    }

    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    geo.setDrawRange(0, (n - 1) * 6);

    // Position the direct laid-flat shadow-copy hologram clones along the 0.65s short ground streak!
    const ghostCount = this.shadowTrailGhosts.length;
    for (let gi = 0; gi < ghostCount; gi++) {
      const gh = this.shadowTrailGhosts[gi];
      const targetAge = ((gi + 0.45) / ghostCount) * trailDuration;
      const targetT = now - targetAge;
      let best: typeof this.trailSamples[0] | null = null;
      for (let i = n - 1; i >= 0; i--) {
        if (this.trailSamples[i].t <= targetT) {
          best = this.trailSamples[i];
          break;
        }
      }
      if (!best) {
        gh.group.visible = false;
        continue;
      }
      const life = clamp(1 - targetAge / trailDuration, 0, 1);
      gh.group.visible = true;
      gh.group.position.set(best.x, best.y + 0.08 + gi * 0.004, best.z + 0.16);
      gh.group.rotation.set(0, 0, best.tilt);
      gh.mat.opacity = life * life * 0.66;
    }
  }

  private initParticlesAndFx(world: THREE.Group): void {
    this.initShadowTrail(world);
    // 1. Pooled InstancedMesh 3D Particles
    const geo = new THREE.OctahedronGeometry(0.13, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    const inst = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    inst.frustumCulled = false;

    this.particles = [];
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < this.maxParticles; i++) {
      inst.setMatrixAt(i, zeroMat);
      inst.setColorAt(i, white);
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 16,
        color: new THREE.Color(0xffffff),
      });
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

    this.particleMesh = inst;
    world.add(inst);

    // 2. Pooled Shockwave Rings
    this.shockwaves = [];
    const ringGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x00f5ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, ringMat);
      mesh.visible = false;
      world.add(mesh);
      this.shockwaves.push({
        active: false,
        mesh,
        mat: ringMat,
        life: 0,
        maxLife: 0.45,
        maxScale: 3.5,
      });
    }

    // 3. Rival Lightning Snatch Tether Line
    const tetherGeo = new THREE.BufferGeometry();
    const tetherPts = new Float32Array(12 * 3);
    tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPts, 3));
    const tetherMat = new THREE.LineBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    this.tetherLine = new THREE.Line(tetherGeo, tetherMat);
    this.tetherLine.visible = false;
    this.tetherLine.frustumCulled = false;
    world.add(this.tetherLine);
    this.tetherTimer = 0;
  }

  private disposeWorld(): void {
    if (this.livingWorld) {
      this.livingWorld.dispose();
      this.livingWorld = null;
    }

    if (this.playerRig) {
      this.worldGroup?.remove(this.playerRig.group);
      this.playerRig.dispose();
      this.playerRig = null;
    }

    if (this.roadTexture) {
      this.roadTexture.dispose();
      this.roadTexture = null;
    }
    if (this.snatchRoadTexture) {
      this.snatchRoadTexture.dispose();
      this.snatchRoadTexture = null;
    }
    if (this.sideGridTex) {
      this.sideGridTex.dispose();
      this.sideGridTex = null;
    }

    if (this.worldGroup) {
      this.worldGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            m?.dispose();
          }
        }
      });
      this.scene.remove(this.worldGroup);
      this.worldGroup = null;
    }

    this.skyDome = null;
    this.outrunSun = null;
    this.starsMesh = null;
    this.roadMesh = null;
    this.sideGroundMesh = null;
    this.snatchRoadMesh = null;
    this.particleMesh = null;
    this.particles = [];
    this.shockwaves = [];
    this.tetherLine = null;
    this.ramps = [];
    this.sidetracks = [];
    this.wallBuildings = [];
    this.specialPrizes = [];
    this.tunnelRings = [];
    this.sprintFlames = [];
    this.coins = [];
    this.loots = [];
    this.boardPickups = [];
    this.trackItems = [];
    this.projectiles = [];
    this.droppedHazards = [];
    this.rabidFans = [];
    this.barriers = [];
    this.drones = [];
    this.trafficVehicles = [];
    this.highwayHills = [];
    this.subwayBuses = [];
    this.lastBusRoofId = -1;
    this.trailSamples = [];
    this.shadowTrailMesh = null;
    this.shadowTrailPos = null;
    this.shadowTrailCol = null;
    this.shadowTrailGhosts = [];
    this.holoScanTex = null;
    this.rivals = [];
    this.sceneryPool = [];
    this.lampPool = [];
    this.chaserRig = null;
    this.chaserActive = null;
  }

  // ==========================================================================
  // Run State Initialization
  // ==========================================================================

  private resetRunState(stop: RouteStop): void {
    this.phase = 'countdown';
    this.countdownTimer = 2.95;
    this.lastCountdownInt = 3;
    this.elapsed = 0;
    this.worldTime = 0;
    this.timeScale = 1.0;
    this.slowMoTimer = 0;
    this.winTimer = 0;
    this.winFireworkTimer = 0;
    this.runCompleteFired = false;

    this.currentLane = 0;
    this.onSidetrackSide = 0;
    this.activeWallRun = null;
    this.wallRunTilt = 0;
    this.wallSparkTimer = 0;
    this.laneRepeatTimer = 0;
    this.swipeTargetX = null;
    this.swipeCrouchTimer = 0;
    this.px = 0;
    this.py = 0;
    this.pz = 0;
    this.framePrevPz = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.airborne = false;
    this.airTime = 0;
    this.grindingRamp = null;
    this.grindSparkTimer = 0;
    this.crouchCharge = 0;
    this.boardTilt = 0;
    this.boostMeter = 50;
    this.boostBurstTimer = 0;
    this.bailTimer = 0;
    this.flameBoost = 0.25;
    this.flameTrailTimer = 0;

    // Start ON FOOT with persistent earned Traffic-Sign Board stash (0..333, 9s each double-tap!)
    this.boardActive = false;
    this.specialBoardType = 'normal';
    this.boardsCollected = gameStore.getSurfboardStock();
    this.boardTimeLeft = 0;
    this.boardMaxTime = 9.0;
    this.boardShieldReady = false;
    this.heldItem = null;
    this.duckSlideTimer = 0;
    this.pendingAirRoll = false;
    this.duckSlideAnim = 'roll';
    this.slideSparkTimer = 0;
    this.stumbleWindowLeft = 0;
    this.stumbleGraceTimer = 0;
    this.continueSecondsLeft = 10;
    this.continueReason = '';
    this.continueInvulnTimer = 0;
    this.clearChaser();
    this.currentZoneIndex = 1;
    this.biomeIndex = 0;
    this.courseZoneName = 'ZONE 1 • INTERSTATE FREEWAY';
    this.inBonusSidetrack = false;
    this.coinStreak = 0;
    this.coinStreakTimer = 0;
    this.lastSpaceTapMs = 0;
    this.footstepSparkTimer = 0;
    this.rabidFanAlert = null;
    this.rabidFanAlertTimer = 0;

    this.comboBuffer = [];
    this.comboBufferTimer = 0;
    this.activeTrick = null;
    this.activeAnim = 'run';
    this.animTimer = 0;
    this.animDuration = 0.6;
    this.comboCount = 0;
    this.comboPoints = 0;
    this.score = 0;
    this.cash = 0;
    this.coinCash = 0;
    this.lootCash = 0;
    this.tricksLanded = 0;
    this.bestCombo = 0;
    this.snatchLootCount = 0;
    this.rivalsSnatched = 0;
    this.relicSnatched = false;
    this.nearbyRivalSnatchable = false;
    this.inSnatchZone = false;
    this.checkpointIndex = 0;
    this.currentPlace = 4;
    this.gpsBanner = `HEADING ${stop.highway} • ${stop.city.toUpperCase()}, ${stop.code}`;
    this.gpsBannerTimer = 4.0;
    this.calloutId = 0;
    this.lastCallout = null;
    this.calloutTimer = 0;
    this.highlightFlagTimer = 0;
    this.pendingReplayCallout = undefined;

    this.camPos.set(0, 4.6, 9.6);
    this.camLook.set(0, 1.5, -14);
    this.camShake = 0;
    this.camFov = 66;
    this.winOrbitAngle = 0.3;

    if (this.playerRig) {
      this.playerRig.group.position.set(0, 0, 0);
      this.playerRig.group.rotation.set(0, 0, 0);
    }
  }

  // ==========================================================================
  // Main Loop
  // ==========================================================================

  private startLoop(): void {
    this.lastRafTime = performance.now();
    this.avgFrameMs = 16.6;
    const tick = (now: number) => {
      if (this.disposed || this.activeMode === 'idle') return;
      this.rafId = requestAnimationFrame(tick);

      const rawMs = Math.max(1, now - this.lastRafTime);
      this.lastRafTime = now;

      // Adaptive anti-skip frame-pacing guard: if slow mobile GPU drops below ~40fps, lower DPR & disable bloom!
      this.avgFrameMs = this.avgFrameMs * 0.92 + Math.min(rawMs, 60) * 0.08;
      if (!this.adaptiveScaleDropped && this.avgFrameMs > 24.0) {
        this.adaptiveScaleDropped = true;
        this.bloomEnabled = false;
        this.renderer.setPixelRatio(this.isMobileDevice ? 0.8 : 1.0);
      }

      // Clamp step strictly <= 33ms so brief mobile hiccups NEVER cause teleporting/skipping!
      const realDt = clamp(rawMs / 1000, 0.001, 0.033);

      if (!this.paused) {
        if (this.activeMode === 'run') {
          this.updateRun(realDt);
        } else if (this.activeMode === 'replay') {
          this.updateReplay(realDt);
        }
      }

      this.renderFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private renderFrame(): void {
    if (!this.isMobileDevice && this.bloomEnabled && this.composer) {
      try {
        this.composer.render();
        return;
      } catch {
        // Fallback to direct render
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  // ==========================================================================
  // Gameplay Update
  // ==========================================================================

  private getDefaultGroundAnim(): AnimName {
    return this.boardActive ? 'surf' : 'run';
  }

  private updateRun(realDt: number): void {
    const stop = this.currentStop;
    if (!stop || !this.playerRig) return;
    this.playerRig.group.visible = true;

    // Timers running in real time (UI callouts, rabid fan alerts, combo buffer, bullet-time duration)
    if (this.calloutTimer > 0) {
      this.calloutTimer -= realDt;
      if (this.calloutTimer <= 0) {
        this.lastCallout = null;
      }
    }
    if (this.rabidFanAlertTimer > 0) {
      this.rabidFanAlertTimer -= realDt;
      if (this.rabidFanAlertTimer <= 0) {
        this.rabidFanAlert = null;
      }
    }
    if (this.gpsBannerTimer > 0) {
      this.gpsBannerTimer -= realDt;
    }
    if (this.highlightFlagTimer > 0) {
      this.highlightFlagTimer -= realDt;
    }
    if (this.tetherTimer > 0) {
      this.tetherTimer -= realDt;
      this.updateLightningTether();
    } else if (this.tetherLine) {
      this.tetherLine.visible = false;
    }

    // Bullet-time Slow-Mo management (during Mega Ramp apex & 3-step legendary tricks)
    if (this.phase === 'racing' || this.phase === 'snatch_zone') {
      if (this.slowMoTimer > 0) {
        this.slowMoTimer -= realDt;
        this.timeScale = lerp(this.timeScale, 0.42, clamp(realDt * 12, 0, 1));
        if (this.slowMoTimer <= 0) {
          audioEngine.setIntensity(this.inSnatchZone ? 'snatch' : 'race');
        }
      } else {
        this.timeScale = lerp(this.timeScale, 1.0, clamp(realDt * 8, 0, 1));
      }
    } else if (this.phase === 'win_slowmo' || this.phase === 'finished') {
      this.timeScale = lerp(this.timeScale, 0.28, clamp(realDt * 7, 0, 1));
    } else {
      this.timeScale = 1.0;
    }

    const simDt = realDt * this.timeScale;
    this.worldTime += simDt;

    // ── COUNTDOWN PHASE ─────────────────────────────────────────────────────
    if (this.phase === 'countdown') {
      this.countdownTimer -= realDt * 1.45;
      const cdInt = Math.ceil(this.countdownTimer);
      if (cdInt < this.lastCountdownInt && cdInt >= 1) {
        this.lastCountdownInt = cdInt;
        audioEngine.playCountdown(cdInt);
        this.emitHudSnapshot();
      }

      // Dramatic sprinter crouch revving animation on starting grid (ON FOOT!)
      this.playerRig.update({
        dt: simDt,
        time: this.worldTime,
        speedRatio: 0.25,
        leanX: Math.sin(this.worldTime * 3) * 0.15,
        airborne: false,
        animType: 'crouch',
        animProgress: 0.5,
        flameBoost: 0.45 + Math.sin(this.worldTime * 10) * 0.2,
        boardVisible: this.boardActive,
      });
      for (const r of this.rivals) {
        r.rig.update(simDt, this.worldTime, r.hasBag);
      }

      this.updateEnvironmentFollow(this.pz, simDt);
      this.updateParticles(simDt);
      this.updateCameraRun(realDt);

      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
        this.activeAnim = this.getDefaultGroundAnim();
        this.speed = this.baseCruiseSpeed * 0.72;
        this.flameBoost = 1.4;
        audioEngine.playCountdown(0);
        this.pushCallout(`GO! ${stop.highway} BLAZE!`, '🔥', stop.theme.neonPrimary);
        this.spawnShockwave(this.px, 0.2, this.pz, stop.theme.neonPrimary, 3.6);
        this.spawnBurst(this.px, 0.6, this.pz, 26, [stop.theme.neonPrimary, '#ffe600', '#ff006e'], 12);
        this.emitHudSnapshot();
      }
      return;
    }

    // ── WIN SLOW-MO & FINISHED CELEBRATION PHASE ────────────────────────────
    if (this.phase === 'win_slowmo' || this.phase === 'finished') {
      this.winTimer += realDt;
      this.winFireworkTimer -= realDt;

      // Gentle glide past finish arch with Traffic-Sign Board auto-deployed for victory dance!
      const targetZ = -this.courseLength - 10;
      this.pz = lerp(this.pz, targetZ, clamp(simDt * 1.8, 0, 1));
      this.px = lerp(this.px, 0, clamp(simDt * 2.5, 0, 1));
      this.py = lerp(this.py, 0, clamp(simDt * 4, 0, 1));
      this.speed = Math.max(0, this.speed - simDt * 28);
      this.flameBoost = 2.5;
      this.boardActive = true;
      this.activeAnim = 'win_dance';

      this.playerRig.group.position.set(this.px, this.py, this.pz);
      this.playerRig.group.rotation.set(0, 0, 0);
      this.playerRig.update({
        dt: simDt,
        time: this.worldTime * 1.4,
        speedRatio: 0.4,
        leanX: 0,
        airborne: false,
        animType: 'win_dance',
        animProgress: (this.winTimer * 0.6) % 1,
        flameBoost: 2.5,
        isWinning: true,
        boardVisible: true,
      });

      // Rivals coast past finish too
      for (const r of this.rivals) {
        r.z -= r.speed * 0.35 * simDt;
        r.rig.group.position.set(r.x, Math.max(r.y, this.getHillHeightAt(r.z)), r.z);
        r.rig.update(simDt, this.worldTime, r.hasBag);
      }

      // Launch celebratory 3D sky fireworks around the finish arch!
      if (this.winFireworkTimer <= 0) {
        this.winFireworkTimer = 0.42;
        const fx = (Math.random() * 2 - 1) * 14;
        const fy = 6.5 + Math.random() * 8.5;
        const fz = -this.courseLength - 4 + (Math.random() * 2 - 1) * 10;
        const palettes = [
          ['#00f5ff', '#ffffff', '#38bdf8'],
          ['#ff007f', '#ffe600', '#ff8c00'],
          ['#39ff14', '#00ffcc', '#ffffff'],
          ['#ffd700', '#ff00aa', '#a855f7'],
        ];
        const pal = palettes[Math.floor(Math.random() * palettes.length)];
        this.spawnBurst(fx, fy, fz, 32, pal, 14);
        this.spawnShockwave(fx, fy, fz, pal[0], 4.2);
      }

      this.updateEnvironmentFollow(this.pz, simDt);
      this.updateParticles(simDt);

      // Capture victory slow-mo frames into ReplayRecorder before finalizing!
      if (this.phase === 'win_slowmo') {
        this.captureReplayFrame();
      }

      // 360° low-angle slow-mo victory camera orbit!
      this.winOrbitAngle += realDt * 0.72;
      const orbitR = 7.4;
      const desiredCam = new THREE.Vector3(
        this.px + Math.sin(this.winOrbitAngle) * orbitR,
        this.py + 2.35 + Math.sin(this.winOrbitAngle * 2) * 0.45,
        this.pz + Math.cos(this.winOrbitAngle) * orbitR
      );
      this.camPos.lerp(desiredCam, clamp(realDt * 5.0, 0, 1));
      this.camLook.lerp(new THREE.Vector3(this.px, this.py + 1.5, this.pz), clamp(realDt * 7.0, 0, 1));
      this.camFov = lerp(this.camFov, 56, clamp(realDt * 4, 0, 1));
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);

      if (this.phase === 'win_slowmo' && this.winTimer >= 3.6 && !this.runCompleteFired) {
        this.runCompleteFired = true;
        this.phase = 'finished';
        const result = this.finalizeRunResult(stop);
        this.emitHudSnapshot();
        this.callbacks.onRunComplete(result);
        return;
      }

      this.hudEmitTimer += realDt;
      if (this.hudEmitTimer >= 0.05) {
        this.hudEmitTimer = 0;
        this.emitHudSnapshot();
      }
      return;
    }

    // ── 10-SECOND CONTINUE COUNTDOWN PHASE (Ad / Pay Hook Ready!) ───────────
    if (this.phase === 'continue_prompt') {
      this.continueSecondsLeft = Math.max(0, this.continueSecondsLeft - realDt);
      if (this.chaserRig) {
        this.chaserRig.group.position.set(this.px, 0, this.pz + 3.2);
        this.chaserRig.update(this.worldTime);
      }
      this.updateParticles(realDt);
      this.hudEmitTimer += realDt;
      if (this.hudEmitTimer >= 0.08) {
        this.hudEmitTimer = 0;
        this.emitHudSnapshot();
      }
      if (this.continueSecondsLeft <= 0) {
        this.finishRunEarly();
      }
      return;
    }

    // ── ACTIVE RACING / SNATCH & GRAB ZONE PHASE ────────────────────────────
    this.elapsed += simDt;

    // Live Shared-Link Multiplayer 20Hz State Broadcast
    if (multiplayerManager.isActiveSession()) {
      this.mpSendTimer += realDt;
      if (this.mpSendTimer >= 0.05) {
        this.mpSendTimer = 0;
        multiplayerManager.sendRaceState({
          playerId: multiplayerManager.getLocalPlayerId(),
          x: this.px,
          y: this.py,
          z: this.pz,
          speed: this.speed,
          boardActive: this.boardActive,
          animType: this.activeAnim,
          animProgress: this.animDuration > 0 ? clamp(this.animTimer / this.animDuration, 0, 1) : 0,
          finished: false,
          finishTime: 0,
          score: Math.round(this.score),
        });
      }
    }

    // Pursuer Chase (Police / Dog / Fire-Breathing Dragon) & 6-Second Stumble Window!
    if (this.continueInvulnTimer > 0) this.continueInvulnTimer = Math.max(0, this.continueInvulnTimer - simDt);
    if (this.stumbleGraceTimer > 0) this.stumbleGraceTimer = Math.max(0, this.stumbleGraceTimer - simDt);
    if (this.stumbleWindowLeft > 0) {
      this.stumbleWindowLeft = Math.max(0, this.stumbleWindowLeft - simDt);
      if (this.chaserRig) {
        // Close right in behind Pegman during the 6-second danger window!
        const targetOffset = 3.8 + (1 - this.stumbleWindowLeft / 6.0) * 3.2;
        this.chaserZOffset = lerp(this.chaserZOffset, targetOffset, clamp(simDt * 5.0, 0, 1));
        this.chaserRig.group.position.x = lerp(this.chaserRig.group.position.x, this.px, clamp(simDt * 7.5, 0, 1));
        this.chaserRig.group.position.z = this.pz + this.chaserZOffset;
        this.chaserRig.update(this.worldTime);
      }
      if (this.stumbleWindowLeft <= 0) {
        this.clearChaser();
        this.pushCallout('✅ ESCAPED THE CHASE!', '💨', '#39ff14');
      }
    } else if (this.chaserRig) {
      this.clearChaser();
    }

    // 0. Traffic-Sign Board active duration countdown (9s standard or special Jet/Glide/Speed!)
    if (this.boardActive) {
      this.boardTimeLeft -= simDt;
      if (this.boardTimeLeft <= 0) {
        this.boardTimeLeft = 0;
        this.boardActive = false;
        this.specialBoardType = 'normal';
        this.boardShieldReady = false;
        if (
          !this.activeTrick &&
          this.bailTimer <= 0 &&
          this.duckSlideTimer <= 0 &&
          this.activeAnim !== 'crouch'
        ) {
          this.activeAnim = 'run';
        }
        this.pushCallout('👟 BACK ON FOOT! GRAB SIGN BOARDS!', '👟', '#00f5ff');
      }
    }

    // 1. Combo Buffer Flush Timer (runs in realDt so tapping feels crisp even in slow-mo!)
    if (this.comboBuffer.length > 0) {
      this.comboBufferTimer -= realDt;
      const landingSoon = this.airborne && this.py < 1.35 && this.vy < -2;
      if (this.comboBufferTimer <= 0 || landingSoon) {
        const matched = findExactTrick(this.comboBuffer);
        this.comboBuffer = [];
        this.comboBufferTimer = 0;
        if (matched) {
          this.executeTrick(matched, true);
        }
      }
    }

    // 2. Active Trick / Board Deploy / Bail Animation Timers
    if (this.bailTimer > 0) {
      this.bailTimer -= simDt;
      if (this.bailTimer <= 0 && this.activeAnim === 'bail') {
        this.activeAnim = this.getDefaultGroundAnim();
      }
    }

    if (this.activeTrick) {
      this.animTimer += simDt;
      if (this.animTimer >= this.animDuration) {
        this.activeTrick = null;
        if (this.bailTimer <= 0) {
          this.activeAnim = this.getDefaultGroundAnim();
        }
        this.animTimer = 0;
      }
    } else if (this.activeAnim === 'board_deploy') {
      this.animTimer += simDt;
      if (this.animTimer >= this.animDuration) {
        this.animTimer = 0;
        if (this.bailTimer <= 0) {
          this.activeAnim = this.getDefaultGroundAnim();
        }
      }
    }

    // 3. Crisp Magnetic 3-Lane Alignment (-4.2, 0, +4.2), Bonus Sidetracks & Skyscraper Wall-Running!
    // Keyboard lane changes are one-per-press (no auto-repeat skipping); only on-screen steer buttons repeat.
    const leftHeld = this.externalSteer < 0;
    const rightHeld = this.externalSteer > 0;
    const upHeld = !this.airborne && (this.keys.has('ArrowUp') || this.keys.has('KeyW'));
    const downHeld = !this.airborne && !this.grindingRamp && !this.activeWallRun && (this.keys.has('ArrowDown') || this.keys.has('KeyS'));

    const steerAxis = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);

    // Held-key rhythmic magnetic lane repeat (works both grounded AND mid-air!)
    if (steerAxis !== 0 && !this.grindingRamp) {
      this.laneRepeatTimer -= simDt;
      if (this.laneRepeatTimer <= 0) {
        this.stepLane(steerAxis as -1 | 1);
        this.laneRepeatTimer = 0.4;
      }
    } else {
      this.laneRepeatTimer = 0;
    }

    // Dynamic Duck-Off Bonus Sidetrack Entry & Quick Reconnect Turbo Exit!
    let nowInSidetrack = false;
    let activeReconnectSide: -1 | 1 | 0 = 0;

    for (const st of this.sidetracks) {
      if (this.pz <= st.startZ + 12 && this.pz >= st.endZ - 8) {
        if (this.onSidetrackSide === st.side || this.px * st.side > 8.4) {
          nowInSidetrack = true;
          if (!st.entered) {
            st.entered = true;
            audioEngine.playSidetrackEnter();
            this.pushCallout('⚡ BONUS SIDETRACK! GRAB SPECIAL PRIZES!', '💎', '#ffd426');
            this.spawnShockwave(this.px, this.py + 0.4, this.pz, '#ffd426', 4.4);
          }
          // Quick Reconnect curved exit ramp guides player cleanly back to outer highway lane!
          if (this.pz <= st.endZ + 28) {
            activeReconnectSide = st.side;
            this.onSidetrackSide = 0;
            this.currentLane = st.side;
            if (!st.reconnected && this.pz <= st.endZ + 14) {
              st.reconnected = true;
              this.airborne = true;
              this.airTime = 0;
              this.vy = Math.max(this.vy, 15.2 * (this.boardActive ? 1.15 : 1.0));
              this.speed = Math.min(this.maxBoostSpeed * (this.boardActive ? 1.16 : 1.0) + 14, this.speed + 14);
              this.boostBurstTimer = Math.max(this.boostBurstTimer, 1.5);
              this.flameBoost = 2.1;
              audioEngine.playMegaRamp();
              this.pushCallout('⚡ TURBO RECONNECT TO MAIN TRACK!', '🚀', '#00f5ff');
              this.spawnShockwave(this.px, this.py + 0.3, this.pz, '#00f5ff', 4.5);
              this.spawnBurst(this.px, this.py + 0.4, this.pz, 22, ['#00f5ff', '#ffd426', '#39ff14'], 12);
            }
          }
        }
      } else if (this.onSidetrackSide === st.side && this.pz < st.endZ - 8) {
        this.onSidetrackSide = 0;
        this.currentLane = st.side;
      }
    }
    this.inBonusSidetrack = nowInSidetrack;

    // Skyscraper Wall-Run Detection (outer lane sweeps smoothly UP the neon building facade!)
    if (!this.activeWallRun && this.onSidetrackSide === 0 && !this.grindingRamp) {
      for (const wb of this.wallBuildings) {
        if (
          !wb.launched &&
          this.currentLane === wb.side &&
          this.pz <= wb.startZ + 2 &&
          this.pz >= wb.endZ + 16 &&
          this.py < 6.8
        ) {
          this.activeWallRun = wb;
          this.airborne = false;
          this.vy = 0;
          if (!wb.entered) {
            wb.entered = true;
            this.score += 500;
            this.boostMeter = clamp(this.boostMeter + 20, 0, 100);
            this.flameBoost = 2.0;
            audioEngine.playSectionShift();
            this.pushCallout('🏙️ BUILDING WALL-RUN! +500', '🏙️', '#00f5ff');
            this.spawnShockwave(this.px, this.py + 0.8, this.pz, '#00f5ff', 4.0);
          }
          break;
        }
      }
    }

    if (this.activeWallRun) {
      const wb = this.activeWallRun;
      const entryFrac = clamp((wb.startZ - this.pz) / 18, 0, 1);
      const targetWallX = wb.side * (4.2 + entryFrac * 2.65);
      const targetWallY = Math.pow(entryFrac, 1.28) * 5.35;
      const targetTilt = wb.side * 1.28 * entryFrac;

      this.px = lerp(this.px, targetWallX, clamp(simDt * 16, 0, 1));
      this.py = lerp(this.py, targetWallY, clamp(simDt * 16, 0, 1));
      this.vx = 0;
      this.vy = 0;
      this.airborne = false;
      this.wallRunTilt = lerp(this.wallRunTilt, targetTilt, clamp(simDt * 14, 0, 1));

      // Continuous wall-run style points, boost & neon wall sparks!
      const boardTrickMult = this.boardActive ? 1.35 : 1.0;
      this.score += Math.round(340 * simDt * this.trickBonusMult * boardTrickMult);
      this.boostMeter = clamp(this.boostMeter + 20 * simDt, 0, 100);
      this.flameBoost = Math.max(this.flameBoost, 1.45);
      this.wallSparkTimer -= simDt;
      if (this.wallSparkTimer <= 0) {
        this.wallSparkTimer = 0.045;
        this.spawnBurst(
          this.px + wb.side * 0.4,
          this.py + 0.2,
          this.pz - 0.1,
          4,
          [stop.theme.neonPrimary, '#ffd426', stop.theme.neonSecondary],
          7
        );
      }

      // Rooftop Sky Launch Ramp at the far end of the building!
      if (this.pz <= wb.endZ + 12) {
        wb.launched = true;
        this.activeWallRun = null;
        this.currentLane = wb.side;
        this.airborne = true;
        this.airTime = 0;
        this.vy = 22.5 * (this.boardActive ? 1.15 : 1.0);
        this.speed = Math.min(this.maxBoostSpeed * (this.boardActive ? 1.16 : 1.0) + 14, this.speed + 14);
        this.boostBurstTimer = Math.max(this.boostBurstTimer, 1.6);
        this.flameBoost = 2.3;
        this.score += 1000;
        this.slowMoTimer = Math.max(this.slowMoTimer, 0.65);
        this.highlightFlagTimer = 1.6;
        audioEngine.playMegaRamp();
        this.pushCallout('🏙️ ROOFTOP SKY LAUNCH!! +1,000', '🚀', '#ffd426');
        this.spawnShockwave(this.px, this.py, this.pz, '#ffd426', 5.0);
        this.spawnBurst(this.px, this.py + 0.4, this.pz, 28, ['#ffd426', '#00f5ff', '#ff1f8f'], 13);
      }
    } else if (this.grindingRamp) {
      this.wallRunTilt = lerp(this.wallRunTilt, 0, clamp(simDt * 12, 0, 1));
      // Lock cleanly onto the glowing grind rail!
      this.px = lerp(this.px, this.grindingRamp.x, clamp(simDt * 18, 0, 1));
      this.vx = 0;
      this.py = this.grindingRamp.height;
      this.vy = 0;
      this.airborne = false;

      // Rapid grind sparks & combo points!
      const boardTrickMult = this.boardActive ? 1.35 : 1.0;
      this.score += Math.round(280 * simDt * this.trickBonusMult * boardTrickMult);
      this.boostMeter = clamp(this.boostMeter + 18 * simDt, 0, 100);
      this.flameBoost = Math.max(this.flameBoost, 1.15);
      this.grindSparkTimer -= simDt;
      if (this.grindSparkTimer <= 0) {
        this.grindSparkTimer = 0.04;
        this.spawnBurst(this.px, this.py + 0.08, this.pz, 3, ['#ffbe0b', '#ffffff', '#00f5ff'], 6);
      }

      // Exit rail smoothly when reaching its far end (-Z)
      if (this.pz < this.grindingRamp.z - this.grindingRamp.length * 0.52) {
        this.grindingRamp = null;
        this.airborne = true;
        this.vy = 8.2 * (this.boardActive ? 1.18 : 1.0);
        this.airTime = 0;
      }
    } else {
      this.wallRunTilt = lerp(this.wallRunTilt, 0, clamp(simDt * 10, 0, 1));
      // Crisp magnetic snap to exact lane center: -4.2, 0, +4.2 (or ±12.8 on Bonus Sidetrack)!
      const targetX =
        activeReconnectSide !== 0
          ? activeReconnectSide * 4.2
          : this.onSidetrackSide !== 0
            ? this.onSidetrackSide * 12.8
            : this.laneXs[this.currentLane + 1];
      // Critically damped spring: silky lane glide with no overshoot or hard snap.
      const omega = this.airborne ? 13 : 15;
      let rem = simDt;
      while (rem > 1e-6) {
        const h = Math.min(rem, 1 / 120);
        const d = targetX - this.px;
        this.vx += (d * omega * omega - 2 * omega * this.vx) * h;
        this.px += this.vx * h;
        rem -= h;
      }
      if (Math.abs(targetX - this.px) < 0.005 && Math.abs(this.vx) < 0.05) {
        this.px = targetX;
        this.vx = 0;
      }
    }

    // Forward Speed Dynamics (1.16x cruise & max speed while Traffic-Sign Board is deployed!)
    if (this.boostBurstTimer > 0) {
      this.boostBurstTimer -= simDt;
    }

    const boardSpeedMult = !this.boardActive
      ? 1.0
      : this.specialBoardType === 'speed'
        ? 1.45
        : this.specialBoardType === 'jet'
          ? 1.28
          : 1.16;
    const effectiveCruise = this.baseCruiseSpeed * boardSpeedMult;
    const effectiveMaxBoost = this.maxBoostSpeed * boardSpeedMult;

    let targetSpeed = effectiveCruise;
    if (this.inSnatchZone) targetSpeed += 3.5;
    if (this.inBonusSidetrack) targetSpeed += 5.0;
    if (this.activeWallRun) targetSpeed += 6.5;
    if (upHeld) {
      targetSpeed += 7.5;
      this.flameBoost = Math.max(this.flameBoost, 0.75);
    }
    if (this.boostBurstTimer > 0) {
      targetSpeed = effectiveMaxBoost + 6;
    }
    if (this.bailTimer > 0) {
      targetSpeed = this.baseCruiseSpeed * 0.62;
    }

    const accelRate = this.speed < targetSpeed ? 2.8 : 1.9;
    this.speed = lerp(this.speed, targetSpeed, clamp(simDt * accelRate, 0, 1));
    const prevPz = this.pz;
    this.framePrevPz = prevPz;
    this.pz -= this.speed * simDt;

    // Coin Streak Timer Decay
    if (this.coinStreakTimer > 0) {
      this.coinStreakTimer -= simDt;
      if (this.coinStreakTimer <= 0) {
        this.coinStreak = 0;
      }
    }

    // Continuous Dynamic Music Speed-Up & Excitement Scaling!
    const runProgress = clamp(-this.pz / Math.max(1, this.courseLength), 0, 1);
    const liveSpeedRatio = clamp(this.speed / Math.max(1, this.maxBoostSpeed), 0, 1.4);
    audioEngine.setRaceMomentum(runProgress, liveSpeedRatio, this.comboCount, this.inBonusSidetrack || Boolean(this.activeWallRun));

    // Landscape biomes: sky, fog, light & ground colors glide through 5 geographies
    this.updateBiome(runProgress, simDt);

    // 4 Distinct Course Zones Detection + Zone Shift SFX
    const nextZone =
      runProgress >= 0.72 ? 4 : runProgress >= 0.4 ? 3 : runProgress >= 0.24 ? 2 : 1;
    if (nextZone !== this.currentZoneIndex) {
      this.currentZoneIndex = nextZone;
      const zoneNames: Record<number, string> = {
        1: 'ZONE 1 • INTERSTATE FREEWAY',
        2: 'ZONE 2 • CYBER LIGHT-TUNNEL',
        3: 'ZONE 3 • SNATCH & GRAB PLAZA',
        4: 'ZONE 4 • HYPER OVERDRIVE STADIUM',
      };
      this.courseZoneName = zoneNames[nextZone] ?? 'INTERSTATE FREEWAY';
      audioEngine.playSectionShift();
      if (nextZone === 2) {
        this.pushCallout('⚡ ENTERING CYBER LIGHT-TUNNEL!', '🌈', stop.theme.neonPrimary);
        this.gpsBanner = `ZONE 2 • CYBER LIGHT-TUNNEL • HUGE RAMPS AHEAD!`;
        this.gpsBannerTimer = 4.0;
      } else if (nextZone === 4) {
        this.pushCallout('🔥 FINAL OVERDRIVE STADIUM!', '🏁', '#ff1f8f');
        this.gpsBanner = `FINAL OVERDRIVE • FULL SPEED TO ${stop.city.toUpperCase()}!`;
        this.gpsBannerTimer = 4.0;
      }
    }

    // Animate Zone 2 Light-Tunnel Rings & Zone 4 Stadium Flame Pillars
    for (let i = 0; i < this.tunnelRings.length; i++) {
      const m = this.tunnelRings[i].material as THREE.MeshStandardMaterial | undefined;
      if (m && 'emissiveIntensity' in m) {
        m.emissiveIntensity = 0.55 + Math.sin(this.worldTime * 5.2 - i * 0.7) * 0.25;
      }
    }
    for (let i = 0; i < this.sprintFlames.length; i++) {
      const fl = this.sprintFlames[i];
      fl.scale.y = 0.92 + Math.sin(this.worldTime * 11.5 + i * 1.3) * 0.24;
    }

    // Passive score & boost trickle while speeding
    this.score += Math.round(this.speed * simDt * 1.4);
    this.boostMeter = clamp(this.boostMeter + simDt * 4.5, 0, 100);

    // Duck-Roll (on foot) & Front/Back Low Slide (on board) timers + road sparks!
    if (this.swipeCrouchTimer > 0) {
      this.swipeCrouchTimer -= simDt;
    }
    if (this.duckSlideTimer > 0) {
      this.duckSlideTimer = Math.max(0, this.duckSlideTimer - simDt);
      this.animTimer += simDt;
      if (!this.activeTrick && this.bailTimer <= 0 && this.activeAnim !== 'board_deploy') {
        this.activeAnim = this.duckSlideAnim;
        this.crouchCharge = clamp(this.crouchCharge + simDt * 1.8, 0, 1);
      }
      if (this.boardActive) {
        this.slideSparkTimer -= simDt;
        if (this.slideSparkTimer <= 0) {
          this.slideSparkTimer = 0.045;
          const glow = this.resolvedGear?.board.neonGlow || '#00f5ff';
          this.spawnBurst(this.px, this.py + 0.1, this.pz + 0.35, 3, [glow, '#ffe600', '#ffffff'], 7);
        }
      }
      if (this.duckSlideTimer <= 0 && !downHeld) {
        if (
          !this.activeTrick &&
          this.bailTimer <= 0 &&
          (this.activeAnim === 'roll' ||
            this.activeAnim === 'slide_front' ||
            this.activeAnim === 'slide_back')
        ) {
          this.activeAnim = this.getDefaultGroundAnim();
          this.animTimer = 0;
        }
      }
    } else if (downHeld && !this.activeTrick && this.bailTimer <= 0 && this.activeAnim !== 'board_deploy') {
      this.triggerDuckOrSlide();
    } else {
      this.crouchCharge = Math.max(0, this.crouchCharge - simDt * 3.0);
      if (
        !this.activeTrick &&
        this.bailTimer <= 0 &&
        (this.activeAnim === 'crouch' ||
          this.activeAnim === 'roll' ||
          this.activeAnim === 'slide_front' ||
          this.activeAnim === 'slide_back')
      ) {
        this.activeAnim = this.getDefaultGroundAnim();
      }
    }

    // Vertical Gravity, Jet Board Flight, Glide Board Long-Distance Gliding & Ramp Interaction!
    const rampSurfaceY = this.activeWallRun ? this.py : this.evaluateRampInteraction(prevPz, simDt);

    // Stepping or running off the edge of a bus roof smoothly transitions to airtime (with a mini-hop if switching between buses!)
    if (!this.airborne && !this.grindingRamp && !this.activeWallRun && this.py > rampSurfaceY + 0.35) {
      this.airborne = true;
      this.airTime = 0;
      this.vy = this.lastBusRoofId > 0 ? 6.4 : 0;
    }

    if (!this.activeWallRun) {
      const isJet = this.boardActive && this.specialBoardType === 'jet';
      const isGlide = this.boardActive && this.specialBoardType === 'glide' && !this.pendingAirRoll;
      const snapSpd = this.airborne ? 21.5 : 24.0;
      const targetXNow = this.px;

      if (
        !this.grindingRamp &&
        rustPhysics.stepPlayer(
          this.px,
          this.vx,
          this.py,
          this.vy,
          simDt,
          targetXNow,
          snapSpd,
          this.airborne,
          isJet,
          isGlide,
          rampSurfaceY,
          this.worldTime,
          false
        ) &&
        rustPhysics.playerBuf
      ) {
        this.py = rustPhysics.playerBuf[2];
        this.vy = rustPhysics.playerBuf[3];
        const landed = rustPhysics.playerBuf[4] > 0.5;
        if (isJet) {
          this.airborne = true;
          this.airTime += simDt;
          if (!this.isMobileDevice && Math.random() < simDt * 18) {
            this.spawnParticle(
              this.px + (Math.random() - 0.5) * 0.6,
              this.py + 0.1,
              this.pz + 0.9,
              (Math.random() - 0.5) * 1.4,
              -1.2,
              4.0,
              0.32,
              0.7,
              0,
              Math.random() < 0.5 ? '#ff6a00' : '#00f5ff'
            );
          }
        } else if (this.airborne) {
          this.airTime += simDt;
          if (isGlide && this.vy < 0 && !this.isMobileDevice && Math.random() < simDt * 14) {
            this.spawnParticle(
              this.px + (Math.random() > 0.5 ? 0.9 : -0.9),
              this.py + 0.35,
              this.pz + 0.5,
              0,
              0.2,
              2.5,
              0.38,
              0.55,
              0,
              '#00f5ff'
            );
          }
          if (landed) {
            this.airborne = false;
            this.onPlayerLand();
          }
        } else {
          this.airTime = 0;
        }
      } else if (isJet) {
        // JS Fallback while WASM initializes on frame 0
        const hoverY = 4.6 + Math.sin(this.worldTime * 4.5) * 0.28;
        this.py = lerp(this.py, Math.max(hoverY, rampSurfaceY + 1.2), clamp(simDt * 6.5, 0, 1));
        this.vy = 0;
        this.airborne = true;
        this.airTime += simDt;
      } else if (this.airborne && !this.grindingRamp) {
        this.airTime += simDt;
        const isGliding = isGlide && this.vy < 0;
        const grav = isGliding ? 8.4 : 30.5;
        this.vy -= grav * simDt;
        if (isGliding) this.vy = Math.max(this.vy, -3.4);
        this.py += this.vy * simDt;

        const floorY = Math.max(0, rampSurfaceY);
        if (this.py <= floorY && this.vy <= 0) {
          this.py = floorY;
          this.vy = 0;
          this.airborne = false;
          this.onPlayerLand();
        }
      } else if (!this.grindingRamp) {
        this.py = Math.max(0, rampSurfaceY);
        this.airTime = 0;
      }
    }

    // Subtle colorful neon footstep sparks every 0.14s while sprinting ON FOOT!
    if (!this.boardActive && !this.airborne && !this.grindingRamp && this.speed > 10) {
      this.footstepSparkTimer -= simDt;
      if (this.footstepSparkTimer <= 0) {
        this.footstepSparkTimer = 0.14;
        const footSide = Math.sin(this.worldTime * 16) >= 0 ? 0.18 : -0.18;
        const sparkPalette = [stop.theme.neonPrimary, stop.theme.neonSecondary, '#ffe600'];
        const sparkCol = sparkPalette[Math.floor(Math.random() * sparkPalette.length)];
        this.spawnParticle(
          this.px + footSide,
          this.py + 0.08,
          this.pz - 0.12,
          (Math.random() - 0.5) * 1.8,
          1.2 + Math.random() * 1.4,
          -Math.abs(Math.random() * 1.4),
          0.28,
          0.42,
          10,
          sparkCol
        );
      }
    }

    // Board lean tilt
    this.boardTilt = lerp(this.boardTilt, clamp(this.vx / 18, -1, 1), clamp(simDt * 12, 0, 1));
    this.flameBoost = lerp(this.flameBoost, this.boostBurstTimer > 0 ? 1.8 : 0.25, clamp(simDt * 3.2, 0, 1));

    // Flaming Hair Boost Trail Embers (kept cleanly ahead of camera lens at z <= this.pz)
    this.flameTrailTimer -= simDt;
    if (this.flameTrailTimer <= 0 && (this.flameBoost > 0.55 || this.airborne || this.boostBurstTimer > 0)) {
      this.flameTrailTimer = 0.045;
      const flameCols = this.resolvedGear?.hair.flamePalette ?? ['#fff7b2', '#ff8c00', '#ff2200'];
      this.spawnParticle(
        this.px + (Math.random() - 0.5) * 0.35,
        this.py + 1.85 + (Math.random() - 0.5) * 0.2,
        this.pz - 0.08,
        (Math.random() - 0.5) * 1.4,
        1.2 + Math.random() * 1.6,
        Math.min(this.speed * 0.08, 3.0),
        0.35,
        0.85,
        -2.5,
        flameCols[Math.floor(Math.random() * flameCols.length)]
      );
    }

    // 4. Snatch & Grab Zone Detection (40%..72%)
    const nowInSnatch = this.pz <= this.snatchStartZ && this.pz >= this.snatchEndZ;
    if (nowInSnatch !== this.inSnatchZone) {
      this.inSnatchZone = nowInSnatch;
      if (nowInSnatch) {
        this.phase = 'snatch_zone';
        audioEngine.setIntensity('snatch');
        audioEngine.playCheckpoint();
        this.pushCallout(`SNATCH & GRAB: ${stop.snatchZoneName.toUpperCase()}!`, '💎', '#ffe600');
        this.gpsBanner = `HEIST ACTIVE • SNATCH LOOT & ${stop.relicName.toUpperCase()}`;
        this.gpsBannerTimer = 5.0;
        this.spawnShockwave(this.px, this.py + 0.6, this.pz, '#ffe600', 5.0);
      } else {
        this.phase = 'racing';
        if (this.slowMoTimer <= 0) {
          audioEngine.setIntensity('race');
        }
        this.pushCallout('HIGHWAY SPRINT TO FINISH!', '🏁', stop.theme.neonSecondary);
        this.gpsBanner = `FINAL SPRINT • ${stop.city.toUpperCase()} FINISH AHEAD`;
        this.gpsBannerTimer = 4.0;
      }
    }

    // 5. Checkpoints (25%, 50%, 75%)
    while (
      this.checkpointIndex < this.checkpointZs.length &&
      this.pz <= this.checkpointZs[this.checkpointIndex]
    ) {
      const cpNum = this.checkpointIndex + 1;
      const cpLabel = this.checkpointNames[this.checkpointIndex];
      this.checkpointIndex++;
      this.score += 500;
      this.boostMeter = clamp(this.boostMeter + 16, 0, 100);
      audioEngine.playCheckpoint();
      this.pushCallout(`CHECKPOINT ${cpNum} • +500`, '📍', '#00f5ff');
      this.gpsBanner = `CP ${cpNum}/3 PASSED • ${cpLabel}`;
      this.gpsBannerTimer = 3.5;
      this.spawnShockwave(this.px, this.py + 0.5, this.pz, '#00f5ff', 4.2);
    }

    // 6. Coins, Traffic-Sign Board Pickups, Special Sidetrack Prizes, Loot Crates, Barriers & Security Drones
    this.updateCollectiblesAndHazards(simDt, stop);

    // 6b. Occasional Rabid Super-Fans vaulting onto the highway!
    this.updateRabidFans(simDt);

    // 7. Rival Pegman AI & Snatch Proximity
    this.updateRivals(simDt, stop);

    // 8. Update Player Rig Pose
    const animProgress =
      this.activeTrick ||
      this.activeAnim === 'board_deploy' ||
      this.activeAnim === 'roll' ||
      this.activeAnim === 'slide_front' ||
      this.activeAnim === 'slide_back'
        ? clamp(this.animTimer / Math.max(0.05, this.animDuration), 0, 1)
        : this.activeAnim === 'bail'
          ? clamp(1 - this.bailTimer / 0.45, 0, 1)
          : 0;

    this.playerRig.group.visible =
      this.continueInvulnTimer <= 0 || Math.floor(this.worldTime * 16) % 2 === 0;
    this.playerRig.group.position.set(this.px, this.py, this.pz);
    this.playerRig.group.rotation.set(0, 0, 0);
    this.playerRig.update({
      dt: simDt,
      time: this.worldTime,
      speedRatio: clamp(this.speed / this.maxBoostSpeed, 0, 1.3),
      leanX: this.boardTilt,
      airborne: this.airborne,
      animType: this.activeAnim,
      animProgress,
      flameBoost: this.flameBoost,
      boardVisible: this.boardActive,
      wallTilt: this.wallRunTilt,
    });

    // 9. Environment Follow, 3-Second Same-Color Shadow Trail, Particles & Dynamic Camera
    this.updateShadowTrail();
    this.updateEnvironmentFollow(this.pz, simDt);
    this.updateParticles(simDt);
    this.updateCameraRun(realDt);

    // 10. Record 30Hz Replay Frame
    this.captureReplayFrame();

    // 11. Check Finish Line (100%)
    if (this.pz <= -this.courseLength) {
      this.triggerWinSlowMo(stop);
      return;
    }

    // 12. Throttled HUD Update (~13Hz mobile / ~22Hz desktop to prevent DOM layout stutter!)
    this.hudEmitTimer += realDt;
    const hudInterval = this.isMobileDevice ? 0.075 : 0.045;
    if (this.hudEmitTimer >= hudInterval) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private getNearRampLipBonus(): number {
    for (const r of this.ramps) {
      if (r.type !== 'kicker' && r.type !== 'mega' && r.type !== 'huge_boost') continue;
      if (Math.abs(this.px - r.x) <= r.width * 0.58) {
        const lipZ = r.z - r.length * 0.5;
        if (this.pz <= r.z + r.length * 0.5 && this.pz >= lipZ - 2.2) {
          return r.type === 'huge_boost' ? 1.95 : r.type === 'mega' ? 1.75 : 1.38;
        }
      }
    }
    return 1.0;
  }

  private evaluateRampInteraction(prevPz: number, simDt: number): number {
    let surfaceY = 0;
    const boardJumpMult = this.boardActive ? 1.18 : 1.0;
    const boardTrickMult = this.boardActive ? 1.35 : 1.0;
    const effectiveMaxBoost = this.maxBoostSpeed * (this.boardActive ? 1.16 : 1.0);

    for (const r of this.ramps) {
      // Animate & collect Aerial Sky Boost Rings ahead of Huge Boost Ramps!
      if (r.skyRings) {
        for (let idx = 0; idx < r.skyRings.length; idx++) {
          const sr = r.skyRings[idx];
          if (sr.collected) continue;
          sr.mesh.rotation.z = this.worldTime * (2.6 + idx * 0.6);
          const dist = Math.hypot(this.px - sr.worldX, this.py + 0.9 - sr.worldY, this.sweptDz(sr.worldZ));
          if (dist < 4.5) {
            sr.collected = true;
            sr.mesh.visible = false;
            this.score += 600;
            this.cash += 35;
            this.speed = Math.min(effectiveMaxBoost + 18, this.speed + 6);
            this.boostMeter = 100;
            this.flameBoost = 2.4;
            audioEngine.playTrick(idx + 3);
            this.pushCallout('💫 SKY RING BOOST! +600', '💫', '#ffd426');
            this.spawnShockwave(sr.worldX, sr.worldY, sr.worldZ, '#ffd426', 4.6);
            this.spawnBurst(sr.worldX, sr.worldY, sr.worldZ, 24, ['#ffd426', '#00f5ff', '#ff1f8f'], 12);
          }
        }
      }

      // Quick Z cull
      if (Math.abs(this.pz - r.z) > r.length * 0.75 + 6) continue;
      if (Math.abs(this.px - r.x) > r.width * 0.58) continue;

      const entryZ = r.z + r.length * 0.5;
      const lipZ = r.z - r.length * 0.5;
      const sweptOver = prevPz >= lipZ - 1.2 && this.pz <= entryZ;

      if (r.type === 'boost') {
        if (!r.triggered && sweptOver && this.py < 1.25) {
          r.triggered = true;
          this.boostBurstTimer = 1.25;
          this.speed = Math.min(effectiveMaxBoost + 12, this.speed + 18);
          this.boostMeter = clamp(this.boostMeter + 24, 0, 100);
          this.flameBoost = 2.0;
          this.score += 300;
          this.camShake = Math.max(this.camShake, 0.25);
          audioEngine.playJump(this.boardActive, true);
          this.pushCallout('TURBO CHEVRON BOOST!', '⚡', '#00f5ff');
          this.spawnShockwave(r.x, 0.2, r.z, '#00f5ff', 3.4);
          this.spawnBurst(this.px, 0.5, this.pz, 18, ['#00f5ff', '#39ff14', '#ffffff'], 11);
        }
        continue;
      }

      if (r.type === 'grind') {
        if (
          !this.grindingRamp &&
          prevPz >= lipZ + 0.5 &&
          this.pz <= entryZ + 0.6 &&
          this.py >= r.height - 0.85 &&
          this.py <= r.height + 1.15 &&
          this.vy <= 4.0
        ) {
          this.grindingRamp = r;
          this.airborne = false;
          this.py = r.height;
          this.vy = 0;
          this.comboCount = Math.max(1, this.comboCount + 1);
          this.comboPoints += Math.round(250 * this.trickBonusMult * boardTrickMult);
          audioEngine.playTrick(this.comboCount);
          this.pushCallout('HIGHWAY RAIL GRIND!', '⚡', '#ffbe0b');
          this.spawnBurst(this.px, r.height, this.pz, 14, ['#ffbe0b', '#ffffff', '#ff6d00'], 8);
          return r.height;
        }
        continue;
      }

      // 'kicker', 'mega', or 'huge_boost' launch wedge: entryZ (+Z) = 0 -> lipZ (-Z) = height
      if (sweptOver) {
        const progress = clamp((entryZ - this.pz) / r.length, 0, 1);
        const h = progress * r.height;
        if (this.pz >= lipZ - 0.8 && h > surfaceY) surfaceY = h;

        // Swept launch off the lip (tunnel-proof even at max turbo speed!)
        const reachedLip = progress >= 0.72 || (prevPz >= lipZ && this.pz < lipZ);
        if (!r.triggered && reachedLip && this.py <= r.height + 1.6) {
          r.triggered = true;
          const isHuge = r.type === 'huge_boost';
          const isMega = r.type === 'mega';
          const airStat = this.resolvedGear?.board.stats.air ?? 6;
          const baseLaunchVy = isHuge
            ? 31.2 + (airStat - 5) * 0.9
            : isMega
              ? 27.5 + (airStat - 5) * 0.85
              : 19.6 + (airStat - 5) * 0.65;
          const launchVy = baseLaunchVy * boardJumpMult;

          this.airborne = true;
          this.airTime = 0;
          this.py = Math.max(this.py, r.height + 0.16);
          this.vy = Math.max(this.vy, launchVy);
          this.speed = Math.min(effectiveMaxBoost + (isHuge ? 18 : 8), this.speed + (isHuge ? 18 : isMega ? 10 : 5));
          this.flameBoost = isHuge ? 2.5 : isMega ? 2.3 : 1.45;
          this.boostMeter = isHuge ? 100 : clamp(this.boostMeter + (isMega ? 22 : 10), 0, 100);
          if (isHuge) this.boostBurstTimer = Math.max(this.boostBurstTimer, 2.0);

          if (isHuge) {
            this.slowMoTimer = 0.88;
            this.highlightFlagTimer = 2.0;
            this.camShake = Math.max(this.camShake, 0.42);
            audioEngine.playHugeRampBoost();
            audioEngine.setIntensity('slowmo');
            this.pushCallout('🚀 HUGE RAMP BOOST LAUNCH!!', '🚀', '#ffd426');
            this.spawnShockwave(r.x, r.height + 0.3, lipZ, '#ffd426', 6.2);
            this.spawnBurst(r.x, r.height + 0.5, lipZ, 40, ['#ffd426', '#ff1f8f', '#00f5ff'], 15);
          } else if (isMega) {
            // Brief dramatic Slow-Mo Bullet Time on Mega Ramp launch!
            this.slowMoTimer = 0.95;
            this.highlightFlagTimer = 1.6;
            this.camShake = Math.max(this.camShake, 0.35);
            audioEngine.playMegaRamp();
            audioEngine.setIntensity('slowmo');
            this.pushCallout('MEGA RAMP BIG AIR!!', '🚀', '#ff007f');
            this.spawnShockwave(r.x, r.height + 0.2, lipZ, '#ff007f', 5.2);
            this.spawnBurst(r.x, r.height + 0.4, lipZ, 34, ['#ff007f', '#ffe600', '#00f5ff', '#ffffff'], 14);
          } else {
            audioEngine.playJump(this.boardActive, true);
            this.pushCallout('KICKER LAUNCH!', '✨', '#00f5ff');
            this.spawnShockwave(r.x, r.height + 0.1, lipZ, '#00f5ff', 3.0);
            this.spawnBurst(r.x, r.height + 0.2, lipZ, 18, ['#00f5ff', '#ffe600', '#ffffff'], 10);
          }
        }
      }
    }

    // Smooth rolling highway hills elevation
    const hillY = this.getHillHeightAt(this.pz);
    if (hillY > surfaceY) surfaceY = hillY;

    // Subway-Surfers Metro Buses: climb front ramp, run along roof, hop between buses, or crash if below roof!
    let onBusId = -1;
    for (const bus of this.subwayBuses) {
      if (bus.blasted) continue;
      if (bus.hitCooldown > 0) bus.hitCooldown -= simDt;

      const dzRel = bus.z - this.pz;
      const cullFarZ = this.isMobileDevice ? 155 : 220;
      bus.mesh.visible = dzRel < 32 && dzRel > -cullFarZ;
      if (!bus.mesh.visible) continue;

      const dx = Math.abs(this.px - bus.x);
      if (dx > bus.width * 0.56) continue;

      const frontZ = bus.z + bus.length * 0.5;
      const backZ = bus.z - bus.length * 0.5;
      const rampStartZ = frontZ + bus.rampLength;

      // 1) Optional sloped front climb-up ramp
      if (bus.rampLength > 0 && this.pz <= rampStartZ + 0.5 && this.pz >= frontZ - 0.5) {
        const u = clamp((rampStartZ - this.pz) / bus.rampLength, 0, 1);
        const h = u * bus.roofY;
        if (h > surfaceY) surfaceY = h;
        onBusId = bus.id;
        continue;
      }

      // 2) Over or colliding with the bus body
      if (this.pz <= frontZ + 0.65 && this.pz >= backZ - 0.65) {
        if (this.py >= bus.roofY - 1.05) {
          // Safely on or landing on top of the bus roof!
          if (bus.roofY > surfaceY) surfaceY = bus.roofY;
          onBusId = bus.id;
          if (this.lastBusRoofId !== bus.id) {
            const hoppedBetween = this.lastBusRoofId > 0;
            this.lastBusRoofId = bus.id;
            this.score += hoppedBetween ? 220 : 120;
            this.boostMeter = clamp(this.boostMeter + (hoppedBetween ? 12 : 6), 0, 100);
            audioEngine.playJump(this.boardActive, true);
            this.spawnBurst(this.px, bus.roofY + 0.2, this.pz, 12, ['#00f5ff', '#ffd426', '#ffffff'], 8);
            this.pushCallout(hoppedBetween ? '🚌 BUS-TO-BUS HOP! +220' : '🚌 ROOFTOP RUN! +120', '🚌', '#00f5ff');
          }
        } else if (bus.hitCooldown <= 0 && this.continueInvulnTimer <= 0) {
          bus.hitCooldown = 1.4;
          if (this.boardActive) {
            bus.blasted = true;
            bus.mesh.visible = false;
            this.explodeBoardSave('💥 BOARD EXPLODED! SMASHED METRO BUS!');
          } else if (dx < bus.width * 0.42) {
            this.triggerContinuePrompt('🚌 SMASHED INTO METRO BUS!');
          } else {
            this.handleStumbleOrCatch('🚌 BUS SIDE-SCRAPE!', '#ff6a00');
            this.spawnBurst(this.px, 1.0, this.pz, 16, ['#ff6a00', '#ffbe0b', '#ffffff'], 10);
          }
        }
      }
    }
    if (onBusId === -1 && !this.airborne && this.py < 0.4) {
      this.lastBusRoofId = -1;
    }

    return surfaceY;
  }

  private getHillHeightAt(z: number): number {
    for (let i = 0; i < this.highwayHills.length; i++) {
      const h = this.highwayHills[i];
      const halfL = h.length * 0.5;
      if (z <= h.z + halfL && z >= h.z - halfL) {
        const u = (h.z + halfL - z) / h.length;
        return h.peakHeight * 0.5 * (1 - Math.cos(2 * Math.PI * u));
      }
    }
    return 0;
  }

  private executeTrick(trick: TrickDefinition, isAir: boolean): void {
    this.activeTrick = trick;
    this.activeAnim = trick.animType;
    this.animTimer = 0;
    this.animDuration = trick.duration;
    this.flameBoost = Math.max(this.flameBoost, trick.triggersSlowMo ? 2.4 : 1.55);

    const boardTrickMult = this.boardActive ? 1.35 : 1.0;

    if (isAir) {
      this.comboCount += 1;
      const pts = Math.round(trick.points * this.comboCount * this.trickBonusMult * boardTrickMult);
      this.comboPoints += pts;
      this.boostMeter = clamp(this.boostMeter + 12 + this.comboCount * 3, 0, 100);
      // Slight air-hang lift so multi-trick combos feel exhilarating!
      if (this.airborne && this.vy < 4.5) {
        this.vy = Math.min(this.vy + 2.8, 5.2);
      }

      if (trick.category === 'TAUNT') {
        audioEngine.playTaunt();
      } else {
        audioEngine.playTrick(this.comboCount);
      }

      if (trick.triggersSlowMo) {
        this.slowMoTimer = Math.max(this.slowMoTimer, 0.9);
        this.highlightFlagTimer = 1.6;
        audioEngine.setIntensity('slowmo');
      }

      const suffix = this.comboCount > 1 ? ` ×${this.comboCount}` : '';
      this.pushCallout(`${trick.calloutText}${suffix}`, trick.emoteEmoji, trick.flameBurstColor);
      this.spawnShockwave(this.px, this.py + 0.9, this.pz, trick.flameBurstColor, 3.2);
      this.spawnBurst(
        this.px,
        this.py + 1.1,
        this.pz,
        trick.triggersSlowMo ? 32 : 20,
        [trick.flameBurstColor, '#ffffff', '#ffe600'],
        11
      );
    } else {
      // Ground quick-emote taunt!
      const pts = Math.round(trick.points * 0.45 * this.trickBonusMult * boardTrickMult);
      this.score += pts;
      this.tricksLanded += 1;
      this.boostMeter = clamp(this.boostMeter + 8, 0, 100);
      audioEngine.playTaunt();
      this.pushCallout(`${trick.calloutText} +${pts}`, trick.emoteEmoji, trick.flameBurstColor);
      this.spawnBurst(this.px, this.py + 1.2, this.pz, 14, [trick.flameBurstColor, '#ffffff'], 8);
    }
  }

  private onPlayerLand(): void {
    // Flush any pending buffered direction as a last-millisecond trick!
    if (this.comboBuffer.length > 0) {
      const matched = findExactTrick(this.comboBuffer);
      this.comboBuffer = [];
      this.comboBufferTimer = 0;
      if (matched) {
        this.executeTrick(matched, true);
      }
    }

    if (this.comboCount > 0 && this.comboPoints > 0) {
      this.score += this.comboPoints;
      this.tricksLanded += this.comboCount;
      this.bestCombo = Math.max(this.bestCombo, this.comboCount);

      // Landing Boost reward!
      const speedAdd = Math.min(16, 4 + this.comboCount * 3.5);
      const effectiveMax = this.maxBoostSpeed * (this.boardActive ? 1.16 : 1.0);
      this.speed = Math.min(effectiveMax + 8, this.speed + speedAdd);
      this.boostBurstTimer = Math.max(this.boostBurstTimer, 0.5 + this.comboCount * 0.2);
      this.flameBoost = Math.max(this.flameBoost, 1.5);
      this.camShake = Math.max(this.camShake, 0.22);

      this.pushCallout(
        `STOMPED! +${this.comboPoints.toLocaleString()} PTS (${this.comboCount}×)`,
        '🔥',
        '#39ff14'
      );
      this.spawnShockwave(this.px, 0.14, this.pz, '#39ff14', 3.5 + this.comboCount * 0.5);
      this.spawnBurst(this.px, 0.3, this.pz, 22, ['#39ff14', '#ffe600', '#00f5ff'], 10);
    } else if (this.airTime > 0.35) {
      this.spawnShockwave(this.px, 0.12, this.pz, this.resolvedGear?.board.neonGlow || '#00f5ff', 2.2);
    }

    this.comboCount = 0;
    this.comboPoints = 0;
    this.activeTrick = null;
    if (this.pendingAirRoll) {
      this.pendingAirRoll = false;
      this.triggerDuckOrSlide();
    } else if (this.bailTimer <= 0 && this.activeAnim !== 'board_deploy') {
      this.activeAnim = this.getDefaultGroundAnim();
    }
    this.emitHudSnapshot();
  }

  // Z-distance from a pickup to the segment the player swept this frame (0 = passed through it).
  private sweptDz(z: number): number {
    const zMin = Math.min(this.pz, this.framePrevPz);
    const zMax = Math.max(this.pz, this.framePrevPz);
    return z > zMax ? z - zMax : z < zMin ? z - zMin : 0;
  }

  private collectCoin(c: CoinItem): void {
    c.collected = true;
    c.mesh.visible = false;
    this.coinStreak = Math.min(24, this.coinStreak + 1);
    this.coinStreakTimer = 1.25;
    this.score += 100 + Math.min(12, this.coinStreak) * 15;
    this.cash += 8;
    this.coinCash += 8;
    this.boostMeter = clamp(this.boostMeter + 3, 0, 100);
    audioEngine.playCoin(this.coinStreak);
    if (!this.isMobileDevice) {
      this.spawnBurst(c.x, c.y, c.z, 5, ['#ffd700', '#fff7a8', '#00f5ff'], 6);
    }
  }

  private updateCollectiblesAndHazards(simDt: number, stop: RouteStop): void {
    const magnetSq = this.magnetRadius * this.magnetRadius;

    // 1. Coins (Compiled Rust/WASM magnet + pickup pass + mobile distance culling!)
    const cullFarZ = this.isMobileDevice ? 145 : 210;
    const coinCount = Math.min(this.coins.length, 1024);
    if (rustPhysics.isReady() && rustPhysics.coinBuf && rustPhysics.coinCollectedOut && coinCount > 0) {
      const cBuf = rustPhysics.coinBuf;
      for (let i = 0; i < coinCount; i++) {
        const c = this.coins[i];
        const b = i * 4;
        cBuf[b] = c.x;
        cBuf[b + 1] = c.y;
        cBuf[b + 2] = c.z;
        cBuf[b + 3] = c.collected ? 0 : 1;
      }
      const hitN = rustPhysics.stepCoins(coinCount, simDt, this.px, this.py, this.pz, this.framePrevPz, magnetSq);
      for (let i = 0; i < coinCount; i++) {
        const c = this.coins[i];
        if (c.collected) continue;
        const b = i * 4;
        c.x = cBuf[b];
        c.y = cBuf[b + 1];
        c.z = cBuf[b + 2];
        const dz = c.z - this.pz;
        const vis = dz < 16 && dz > -cullFarZ;
        c.mesh.visible = vis;
        if (vis) {
          c.mesh.position.set(c.x, c.y + Math.sin(this.worldTime * 4.5 + c.phase) * 0.14, c.z);
          c.mesh.rotation.y = this.worldTime * 3.2 + c.phase;
        }
      }
      for (let k = 0; k < hitN; k++) {
        const idx = rustPhysics.coinCollectedOut[k];
        const c = this.coins[idx];
        if (!c || c.collected) continue;
        this.collectCoin(c);
      }
      // Handle any overflow coins past 1024 (rare)
      for (let i = coinCount; i < this.coins.length; i++) {
        const c = this.coins[i];
        if (c.collected) continue;
        const rdz = c.z - this.pz;
        const vis = rdz < 16 && rdz > -cullFarZ;
        c.mesh.visible = vis;
        if (!vis) continue;
        const sdz = this.sweptDz(c.z);
        if (Math.abs(sdz) < 1.75) {
          const dx = this.px - c.x;
          const dy = this.py + 0.9 - c.y;
          if (dx * dx + dy * dy + sdz * sdz < 2.65) this.collectCoin(c);
        }
      }
    } else {
      for (const c of this.coins) {
        if (c.collected) continue;
        const dz = c.z - this.pz;
        const vis = dz < 16 && dz > -cullFarZ;
        c.mesh.visible = vis;
        if (!vis) continue;

        c.mesh.rotation.y = this.worldTime * 3.2 + c.phase;
        c.mesh.position.y = c.y + Math.sin(this.worldTime * 4.5 + c.phase) * 0.15;

        const dx = this.px - c.x;
        const dy = this.py + 0.9 - c.y;
        const distSq = dx * dx + dy * dy + dz * dz;

        if (distSq < magnetSq) {
          const pull = clamp(simDt * 14, 0, 1);
          c.x = lerp(c.x, this.px, pull);
          c.y = lerp(c.y, this.py + 0.9, pull);
          c.z = lerp(c.z, this.pz, pull);
          c.mesh.position.set(c.x, c.y, c.z);
        }

        const sdz = this.sweptDz(c.z);
        if (Math.abs(sdz) < 1.7 && dx * dx + dy * dy + sdz * sdz < 2.6) {
          this.collectCoin(c);
        }
      }
    }

    // 1a. Special Sidetrack Jackpot Prize Vaults!
    for (const sp of this.specialPrizes) {
      if (sp.collected) continue;
      const dz = sp.z - this.pz;
      if (dz > 28 || dz < -200) continue;

      const ud = sp.mesh.userData as {
        core?: THREE.Object3D;
        ringA?: THREE.Object3D;
        ringB?: THREE.Object3D;
      };
      if (ud.core) {
        ud.core.rotation.y = this.worldTime * 2.5 + sp.phase;
        ud.core.position.y = 1.68 + Math.sin(this.worldTime * 3.8 + sp.phase) * 0.22;
      }
      if (ud.ringA) {
        ud.ringA.rotation.x = this.worldTime * 2.1 + sp.phase;
        ud.ringA.rotation.z = this.worldTime * 1.4;
      }
      if (ud.ringB) {
        ud.ringB.rotation.y = -this.worldTime * 2.4 + sp.phase;
        ud.ringB.rotation.x = this.worldTime * 1.1;
      }

      const dist = Math.hypot(this.px - sp.x, this.py + 0.9 - sp.y, this.sweptDz(sp.z));
      if (dist < 3.0) {
        sp.collected = true;
        sp.mesh.visible = false;
        this.cash += 200;
        this.lootCash += 200;
        this.score += 2000;
        this.boostMeter = 100;
        this.boostBurstTimer = Math.max(this.boostBurstTimer, 1.8);
        this.flameBoost = 2.4;
        const prevStock = gameStore.getSurfboardStock();
        this.boardsCollected = gameStore.addSurfboards(1);
        if (prevStock >= MAX_SURFBOARD_STOCK) {
          this.cash += 100;
          this.lootCash += 100;
        }
        audioEngine.playSpecialPrize();
        this.pushCallout(
          `👑 SPECIAL PRIZE! +$200 • BOARDS ${this.boardsCollected}/${MAX_SURFBOARD_STOCK}`,
          '👑',
          '#ffd426'
        );
        this.spawnShockwave(sp.x, 1.3, sp.z, '#ffd426', 5.2);
        this.spawnBurst(sp.x, 1.6, sp.z, 34, ['#ffd426', '#00f5ff', '#ff1f8f', '#39ff14'], 14);
        this.emitHudSnapshot();
      }
    }

    // 1b. Collectable Glowing Spinning Traffic-Sign Board Pickups!
    for (const bp of this.boardPickups) {
      if (bp.collected) continue;
      const dz = bp.z - this.pz;
      if (dz > 28 || dz < -200) continue;

      const ud = bp.mesh.userData as {
        boardHolder?: THREE.Group;
        outerRing?: THREE.Group;
        innerRing?: THREE.Mesh;
      };
      if (ud.boardHolder) {
        ud.boardHolder.rotation.y = this.worldTime * 2.2 + bp.phase;
        ud.boardHolder.position.y = 1.32 + Math.sin(this.worldTime * 3.6 + bp.phase) * 0.16;
      }
      if (ud.outerRing) {
        ud.outerRing.rotation.z = this.worldTime * 1.9 + bp.phase;
        ud.outerRing.rotation.y = this.worldTime * 1.1 + bp.phase;
      }
      if (ud.innerRing) {
        ud.innerRing.rotation.x = this.worldTime * 2.4 + bp.phase;
        ud.innerRing.rotation.y = -this.worldTime * 1.7 + bp.phase;
      }

      const dist = Math.hypot(this.px - bp.x, this.py + 0.85 - bp.y, this.sweptDz(bp.z));
      if (dist < 2.8) {
        bp.collected = true;
        bp.mesh.visible = false;
        this.score += 350 + bp.boardCount * 80;
        audioEngine.playBoardCollect();
        this.spawnShockwave(bp.x, 0.9, bp.z, bp.neonGlow || '#00ff88', 4.2);
        this.spawnBurst(bp.x, 1.3, bp.z, 24, ['#00ff88', '#ffd700', '#39ff14', bp.neonGlow], 12);

        const prevStock = gameStore.getSurfboardStock();
        this.boardsCollected = gameStore.addSurfboards(bp.boardCount);

        if (bp.specialType !== 'normal') {
          // Special Board Pickup (🚀 JET / 🪂 GLIDE / ⚡ SPEED) activates immediately for 9 seconds!
          this.boardActive = true;
          this.specialBoardType = bp.specialType;
          this.boardMaxTime = 9.0;
          this.boardTimeLeft = 9.0;
          this.boardShieldReady = true;
          this.flameBoost = 2.3;
          audioEngine.playBoardDeploy();
          const label =
            bp.specialType === 'jet'
              ? `🚀 JET BOARD FLIGHT (9s)! +${bp.boardCount} BOARDS`
              : bp.specialType === 'glide'
                ? `🪂 GLIDE BOARD (9s)! +${bp.boardCount} BOARDS`
                : `⚡ HYPER SPEED BOARD (9s)! +${bp.boardCount} BOARDS`;
          this.pushCallout(label, bp.specialType === 'jet' ? '🚀' : bp.specialType === 'glide' ? '🪂' : '⚡', bp.neonGlow);
        } else if (prevStock >= MAX_SURFBOARD_STOCK) {
          this.cash += 100;
          this.lootCash += 100;
          this.pushCallout(`🪧 MAX BOARDS (${MAX_SURFBOARD_STOCK})! +$100 BONUS!`, '🪧', '#ffd426');
        } else {
          this.pushCallout(
            `🪧 +${bp.boardCount} BOARD${bp.boardCount > 1 ? 'S' : ''}! (${this.boardsCollected}/${MAX_SURFBOARD_STOCK})`,
            '🪧',
            '#00ff88'
          );
        }
        this.emitHudSnapshot();
      }
    }

    // 1c. Same-Lane Throw & Drop Track Item Pickups (for Player!)
    for (const ti of this.trackItems) {
      if (ti.collected) continue;
      const dz = ti.z - this.pz;
      if (dz > 28 || dz < -200) continue;

      const ud = ti.mesh.userData as { cube?: THREE.Object3D; ring?: THREE.Object3D };
      if (ud.cube) {
        ud.cube.rotation.y = this.worldTime * 2.8 + ti.phase;
        ud.cube.rotation.x = this.worldTime * 1.6 + ti.phase;
        ud.cube.position.y = 1.25 + Math.sin(this.worldTime * 4 + ti.phase) * 0.18;
      }
      if (ud.ring) {
        ud.ring.rotation.z = this.worldTime * 2.4;
        ud.ring.rotation.x = Math.PI * 0.35;
      }

      if (Math.hypot(this.px - ti.x, this.sweptDz(ti.z)) < 2.55 && this.py < 2.8) {
        ti.collected = true;
        ti.mesh.visible = false;
        this.heldItem = getTrackItemMeta(ti.type);
        this.score += 200;
        audioEngine.playLootSnatch();
        this.spawnShockwave(ti.x, 0.8, ti.z, '#00f5ff', 3.2);
        this.pushCallout(
          `${this.heldItem.emoji} GOT ${this.heldItem.name}! (${this.heldItem.action} SAME LANE)`,
          this.heldItem.emoji,
          '#00f5ff'
        );
        this.emitHudSnapshot();
      }
    }

    // 1d. Active Forward-Thrown Shock-Sign Projectiles (Strictly SAME-LANE Hits!)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= simDt;
      proj.z -= proj.speed * simDt;
      proj.mesh.position.set(proj.x, 0.95 + Math.sin(this.worldTime * 14) * 0.12, proj.z);
      proj.mesh.rotation.y += simDt * 18;

      let consumed = proj.life <= 0;

      // Hit check against Player (ONLY when in the EXACT SAME LANE!)
      if (
        !consumed &&
        proj.ownerId !== 'player' &&
        this.currentLane === proj.lane &&
        Math.abs(this.px - proj.x) <= 1.85 &&
        Math.abs(this.pz - proj.z) < 2.2 &&
        this.py < 2.1
      ) {
        consumed = true;
        this.spawnBurst(proj.x, 1.0, proj.z, 20, ['#00f5ff', '#ffe600', '#ffffff'], 11);
        this.handleStumbleOrCatch('⚡ HIT BY LANE SHOCK SIGN!', '#00f5ff');
      }

      // Hit check against Rivals (ONLY when in the EXACT SAME LANE!)
      if (!consumed) {
        for (const r of this.rivals) {
          if (proj.ownerId === `rival_${r.id}`) continue;
          const rLane = getLaneFromX(r.x);
          if (
            rLane === proj.lane &&
            Math.abs(r.x - proj.x) <= 1.85 &&
            Math.abs(r.z - proj.z) < 2.4 &&
            r.y < 2.1
          ) {
            consumed = true;
            r.slowTimer = 2.6;
            r.speed *= 0.52;
            r.snatchFlash = 1.2;
            this.spawnShockwave(r.x, 0.9, r.z, '#00f5ff', 3.8);
            this.spawnBurst(r.x, 1.1, r.z, 22, ['#00f5ff', '#ffe600', '#ffffff'], 11);
            if (proj.ownerId === 'player') {
              this.score += 300;
              audioEngine.playLootSnatch();
              this.pushCallout('⚡ SAME-LANE HIT! RIVAL SLOWED +300', '⚡', '#00f5ff');
              this.emitHudSnapshot();
            }
            break;
          }
        }
      }

      if (consumed) {
        this.worldGroup?.remove(proj.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // 1e. Dropped Behind Hazards (Traffic Cone Traps & Oil Slicks — Strictly SAME-LANE Hits!)
    for (let i = this.droppedHazards.length - 1; i >= 0; i--) {
      const haz = this.droppedHazards[i];
      haz.life -= simDt;
      if (haz.type === 'oil_slick') {
        haz.mesh.rotation.y += simDt * 0.8;
      }

      // Hit check against Player (ONLY when in the EXACT SAME LANE & low!)
      if (
        !haz.triggered &&
        haz.ownerId !== 'player' &&
        this.currentLane === haz.lane &&
        Math.abs(this.px - haz.x) <= 1.85 &&
        Math.abs(this.pz - haz.z) < 2.1 &&
        this.py < 1.2
      ) {
        haz.triggered = true;
        this.spawnBurst(haz.x, 0.6, haz.z, 18, ['#ff6b00', '#d946ef', '#ffffff'], 10);
        this.handleStumbleOrCatch(
          haz.type === 'traffic_cone' ? '🚧 HIT DROPPED CONE TRAP!' : '🛢️ SLIPPED ON OIL SLICK!',
          haz.type === 'traffic_cone' ? '#ff6b00' : '#d946ef'
        );
      }

      // Hit check against Rivals (ONLY when in the EXACT SAME LANE!)
      if (!haz.triggered) {
        for (const r of this.rivals) {
          if (haz.ownerId === `rival_${r.id}`) continue;
          const rLane = getLaneFromX(r.x);
          if (
            rLane === haz.lane &&
            Math.abs(r.x - haz.x) <= 1.85 &&
            Math.abs(r.z - haz.z) < 2.2 &&
            r.y < 1.2
          ) {
            haz.triggered = true;
            r.slowTimer = 2.8;
            r.speed *= 0.48;
            r.snatchFlash = 1.2;
            this.spawnShockwave(r.x, 0.4, r.z, '#ff6b00', 3.4);
            this.spawnBurst(r.x, 0.7, r.z, 20, ['#ff6b00', '#d946ef', '#ffffff'], 10);
            if (haz.ownerId === 'player') {
              this.score += 300;
              audioEngine.playLootSnatch();
              this.pushCallout('🚧 SAME-LANE TRAP HIT! RIVAL SLOWED +300', '🚧', '#ff6b00');
              this.emitHudSnapshot();
            }
            break;
          }
        }
      }

      if (haz.triggered || haz.life <= 0) {
        this.worldGroup?.remove(haz.mesh);
        this.droppedHazards.splice(i, 1);
      }
    }

    // 2. Snatch & Grab Loot Crates & Golden State Relic
    const lootMagnetSq = (this.magnetRadius + 1.2) * (this.magnetRadius + 1.2);
    for (const l of this.loots) {
      if (l.collected) continue;
      const dz = l.z - this.pz;
      if (dz > 28 || dz < -180) continue;

      l.mesh.rotation.y = this.worldTime * (l.rarity === 'relic' ? 2.4 : 1.7) + l.phase;
      l.mesh.position.y =
        (l.rarity === 'relic' ? 0.45 : 0.12) + Math.sin(this.worldTime * 3.5 + l.phase) * 0.22;

      const dx = this.px - l.x;
      const dy = this.py + 0.9 - l.y;
      const distSq = dx * dx + dy * dy + dz * dz;
      const lsdz = this.sweptDz(l.z);

      if (distSq < lootMagnetSq) {
        const pull = clamp(simDt * 10, 0, 1);
        l.x = lerp(l.x, this.px, pull);
        l.z = lerp(l.z, this.pz, pull);
        l.mesh.position.x = l.x;
        l.mesh.position.z = l.z;
      }

      if (dx * dx + dy * dy + lsdz * lsdz < 3.6) {
        l.collected = true;
        l.mesh.visible = false;

        if (l.rarity === 'relic') {
          this.relicSnatched = true;
          this.snatchLootCount += 1;
          this.cash += 250;
          this.lootCash += 250;
          this.score += 2500;
          this.boostMeter = 100;
          this.boostBurstTimer = 1.6;
          this.flameBoost = 2.4;
          this.highlightFlagTimer = 1.8;
          this.camShake = Math.max(this.camShake, 0.42);
          audioEngine.playRelic();
          this.pushCallout(`RELIC SNATCHED: ${stop.relicName.toUpperCase()}! +$250`, '👑', '#ffd700');
          this.spawnShockwave(l.x, l.y, l.z, '#ffd700', 6.0);
          this.spawnBurst(l.x, l.y + 0.5, l.z, 40, ['#ffd700', '#00f5ff', '#ff00aa', '#ffffff'], 15);
        } else if (l.rarity === 'gear') {
          this.snatchLootCount += 1;
          this.cash += 75;
          this.lootCash += 75;
          this.score += 750;
          this.boostMeter = clamp(this.boostMeter + 35, 0, 100);
          this.boostBurstTimer = 1.0;
          this.flameBoost = 1.75;
          audioEngine.playLootSnatch();
          this.pushCallout('GEAR CRATE SNATCHED! +$75', '⚡', '#00f5ff');
          this.spawnShockwave(l.x, l.y, l.z, '#00f5ff', 3.4);
          this.spawnBurst(l.x, l.y + 0.4, l.z, 22, ['#00f5ff', '#a855f7', '#ffffff'], 11);
        } else {
          this.snatchLootCount += 1;
          this.cash += 45;
          this.lootCash += 45;
          this.score += 400;
          this.boostMeter = clamp(this.boostMeter + 12, 0, 100);
          audioEngine.playLootSnatch();
          this.pushCallout('CASH CRATE SNATCHED! +$45', '💵', '#39ff14');
          this.spawnShockwave(l.x, l.y, l.z, '#39ff14', 2.8);
          this.spawnBurst(l.x, l.y + 0.4, l.z, 18, ['#39ff14', '#ffe600', '#ffffff'], 10);
        }
        this.emitHudSnapshot();
      }
    }

    const isDuckingUnder =
      this.duckSlideTimer > 0 ||
      this.activeAnim === 'roll' ||
      this.activeAnim === 'slide_front' ||
      this.activeAnim === 'slide_back';

    // 3. Highway Barriers: Duck-Roll/Board-Slide UNDER, Jump OVER, Near-Hit = Stumble+Chase, Direct-Hit = 10s Continue!
    for (const b of this.barriers) {
      if (b.hit) continue;
      if (Math.abs(this.pz - b.z) < 1.35 && Math.abs(this.px - b.x) < 1.9 && this.py < 1.15) {
        b.hit = true;
        if (isDuckingUnder) {
          // Cleanly rolled or board-slid underneath the barrier!
          this.score += 150;
          this.boostMeter = clamp(this.boostMeter + 10, 0, 100);
          this.spawnBurst(this.px, 0.25, this.pz, 12, ['#00f5ff', '#39ff14', '#ffffff'], 8);
          this.pushCallout(
            this.boardActive ? '🏄 CLEAN BOARD SLIDE UNDER! +150' : '🌀 TUCK-ROLL UNDER! +150',
            '✨',
            '#39ff14'
          );
          continue;
        }

        b.mesh.visible = false;
        const lateralDist = Math.abs(this.px - b.x);
        if (lateralDist < 0.85 && this.continueInvulnTimer <= 0) {
          // Direct Center Hit! On board -> Board EXPLODES and saves you so you keep playing!
          if (this.boardActive) {
            this.explodeBoardSave('💥 BOARD EXPLODED! SAVED FROM BARRIER!');
            continue;
          } else {
            this.triggerContinuePrompt('💥 DIRECT BARRIER CRASH!');
            return;
          }
        } else {
          // Near-Hit Clip -> On board explodes board or on foot triggers Stumble + Chase!
          this.handleStumbleOrCatch('NEAR-HIT STUMBLE!', '#ff006e');
          this.spawnBurst(b.x, 0.9, b.z, 24, ['#ffb703', '#ff006e', '#ffffff'], 11);
        }
      }
    }

    // 4. Patrolling Security Drones (Roll/Slide under beam, Jump over, Board Explodes & Saves on Direct Hit!)
    for (const d of this.drones) {
      if (d.hitCooldown > 0) d.hitCooldown -= simDt;
      if (Math.abs(d.z - this.pz) > 180) continue;

      d.x = clamp(d.baseX + Math.sin(this.worldTime * d.speed + d.phase) * d.range, -6.8, 6.8);
      d.mesh.position.set(d.x, d.y + Math.sin(this.worldTime * 4 + d.phase) * 0.22, d.z);
      d.mesh.rotation.z = -Math.cos(this.worldTime * d.speed + d.phase) * 0.16;

      const rotors = d.mesh.userData.rotors as THREE.Mesh[] | undefined;
      if (rotors) {
        for (const r of rotors) {
          r.rotation.z += simDt * 18;
        }
      }

      if (
        d.hitCooldown <= 0 &&
        Math.abs(this.pz - d.z) < 1.65 &&
        Math.abs(this.px - d.x) < 1.7 &&
        this.py < 2.1
      ) {
        d.hitCooldown = 1.6;
        if (isDuckingUnder) {
          this.score += 180;
          this.flameBoost = Math.max(this.flameBoost, 1.3);
          this.spawnBurst(this.px, 0.3, this.pz, 12, ['#00f5ff', '#ffe600', '#ffffff'], 8);
          this.pushCallout(
            this.boardActive ? '🏄 SLID UNDER DRONE BEAM! +180' : '🌀 ROLLED UNDER DRONE BEAM! +180',
            '✨',
            '#00f5ff'
          );
          continue;
        }

        const lateralDist = Math.abs(this.px - d.x);
        if (lateralDist < 0.72 && this.continueInvulnTimer <= 0) {
          if (this.boardActive) {
            this.explodeBoardSave('💥 BOARD EXPLODED! SAVED FROM DRONE!');
            continue;
          } else {
            audioEngine.playDroneWarning();
            this.triggerContinuePrompt('🚨 DIRECT DRONE BEAM HIT!');
            return;
          }
        } else {
          audioEngine.playDroneWarning();
          this.handleStumbleOrCatch('DRONE NEAR-HIT!', '#ff1e42');
          this.spawnShockwave(this.px, 0.25, this.pz, '#ff1e42', 3.0);
          this.spawnBurst(this.px, 1.1, this.pz, 20, ['#ff1e42', '#ffbe0b', '#ffffff'], 10);
        }
      }
    }

    // 5. Moving Neon Highway Traffic Vehicles (Compiled Rust/WASM Movement + Collision + Distance Culling!)
    const tvCount = Math.min(this.trafficVehicles.length, 32);
    if (rustPhysics.isReady() && rustPhysics.trafficBuf && rustPhysics.trafficHitOut && tvCount > 0) {
      const tBuf = rustPhysics.trafficBuf;
      for (let i = 0; i < tvCount; i++) {
        const tv = this.trafficVehicles[i];
        if (tv.hitCooldown > 0) tv.hitCooldown -= simDt;
        const b = i * 8;
        tBuf[b] = tv.x;
        tBuf[b + 1] = tv.z;
        tBuf[b + 2] = tv.dir;
        tBuf[b + 3] = tv.speed;
        tBuf[b + 4] = tv.width;
        tBuf[b + 5] = tv.length;
        tBuf[b + 6] = tv.roofY;
        tBuf[b + 7] = tv.blasted ? -1 : tv.hitCooldown > 0 ? 0 : 1;
      }

      rustPhysics.stepTraffic(tvCount, simDt, this.px, this.py, this.pz, this.courseLength);

      for (let i = 0; i < tvCount; i++) {
        const tv = this.trafficVehicles[i];
        if (tv.blasted) {
          tv.mesh.visible = false;
          continue;
        }
        tv.z = tBuf[i * 8 + 1];
        const dz = tv.z - this.pz;
        const vis = dz < 22 && dz > -(cullFarZ + 45);
        tv.mesh.visible = vis;
        if (vis) tv.mesh.position.set(tv.x, this.getHillHeightAt(tv.z), tv.z);
      }

      const hitIdx = rustPhysics.trafficHitOut[0];
      const hitType = rustPhysics.trafficHitOut[1];
      if (hitIdx >= 0 && hitIdx < tvCount) {
        const tv = this.trafficVehicles[hitIdx];
        if (hitType === 1) {
          // Subway Surfers ROOF VAULT!
          tv.hitCooldown = 0.8;
          this.py = Math.max(this.py, tv.roofY + 0.12);
          this.vy = Math.max(this.vy, 11.8);
          this.airborne = true;
          this.airTime = 0;
          this.score += 220;
          this.boostMeter = clamp(this.boostMeter + 12, 0, 100);
          this.flameBoost = Math.max(this.flameBoost, 1.35);
          audioEngine.playJump(this.boardActive, true);
          this.spawnShockwave(this.px, tv.roofY + 0.1, this.pz, '#00f5ff', 3.0);
          this.spawnBurst(this.px, tv.roofY + 0.2, this.pz, 12, ['#00f5ff', '#ffe600', '#ffffff'], 9);
          this.pushCallout('🚗 ROOF VAULT! +220', '🚗', '#00f5ff');
        } else if (hitType === 2 || hitType === 3) {
          tv.hitCooldown = 1.6;
          if (this.continueInvulnTimer <= 0) {
            if (this.boardActive) {
              tv.blasted = true;
              tv.mesh.visible = false;
              this.explodeBoardSave('💥 BOARD EXPLODED! SMASHED TRAFFIC!');
            } else if (hitType === 2) {
              this.triggerContinuePrompt('🚗 SMASHED INTO HIGHWAY TRAFFIC!');
              return;
            } else {
              this.handleStumbleOrCatch('🚗 TRAFFIC SIDE-SCRAPE!', '#ff6a00');
              this.spawnBurst(this.px, 0.9, this.pz, 16, ['#ff6a00', '#ffbe0b', '#ffffff'], 10);
            }
          }
        }
      }
    } else {
      for (const tv of this.trafficVehicles) {
        if (tv.blasted) continue;
        if (tv.hitCooldown > 0) tv.hitCooldown -= simDt;
        tv.z += tv.dir * tv.speed * simDt;
        if (tv.z > -18) tv.z = -this.courseLength + 120;
        else if (tv.z < -this.courseLength + 45) tv.z = -95;
        const dzRel = tv.z - this.pz;
        tv.mesh.visible = dzRel < 22 && dzRel > -(cullFarZ + 45);
        if (tv.mesh.visible) tv.mesh.position.set(tv.x, this.getHillHeightAt(tv.z), tv.z);

        const dz = Math.abs(this.pz - tv.z);
        const dx = Math.abs(this.px - tv.x);
        if (tv.hitCooldown <= 0 && dz < tv.length * 0.5 + 0.65 && dx < tv.width * 0.5 + 0.55) {
          if (this.py >= tv.roofY - 0.55 && this.py <= tv.roofY + 0.85) {
            tv.hitCooldown = 0.8;
            this.py = Math.max(this.py, tv.roofY + 0.12);
            this.vy = Math.max(this.vy, 11.8);
            this.airborne = true;
            this.airTime = 0;
            this.score += 220;
            this.boostMeter = clamp(this.boostMeter + 12, 0, 100);
            audioEngine.playJump(this.boardActive, true);
            this.pushCallout('🚗 ROOF VAULT! +220', '🚗', '#00f5ff');
            continue;
          }
          if (this.py < tv.roofY - 0.55 && this.continueInvulnTimer <= 0) {
            tv.hitCooldown = 1.6;
            if (this.boardActive) {
              tv.blasted = true;
              tv.mesh.visible = false;
              this.explodeBoardSave('💥 BOARD EXPLODED! SMASHED TRAFFIC!');
              continue;
            }
            if (dx < tv.width * 0.42) {
              this.triggerContinuePrompt('🚗 SMASHED INTO HIGHWAY TRAFFIC!');
              return;
            } else {
              this.handleStumbleOrCatch('🚗 TRAFFIC SIDE-SCRAPE!', '#ff6a00');
            }
          }
        }
      }
    }
  }

  private updateRabidFans(simDt: number): void {
    for (const fan of this.rabidFans) {
      if (fan.state === 'waiting') {
        const aheadDist = this.pz - fan.z;
        if (aheadDist < 92 && aheadDist > -12) {
          fan.state = 'vaulting';
          fan.stateTimer = 0;
          audioEngine.playRabidFan();
          this.rabidFanAlert = '🚨 RABID FAN BREAKING ONTO THE COURSE!';
          this.rabidFanAlertTimer = 2.6;
        }
      } else if (fan.state === 'vaulting') {
        fan.stateTimer += simDt;
        const t = clamp(fan.stateTimer / 0.55, 0, 1);
        fan.x = lerp(fan.side * 9.8, fan.side * 6.4, t);
        fan.y = Math.sin(t * Math.PI) * 2.1;
        fan.rig.group.rotation.y = fan.side < 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        if (t >= 1) {
          fan.state = 'chasing';
          fan.stateTimer = 0;
          fan.y = 0;
        }
      } else if (fan.state === 'chasing') {
        const dx = this.px - fan.x;
        const maxStep = 6.5 * simDt;
        if (Math.abs(dx) <= maxStep) {
          fan.x = this.px;
        } else {
          fan.x += Math.sign(dx) * maxStep;
        }
        fan.x = clamp(fan.x, -6.4, 6.4);
        fan.z += 5.5 * simDt;
        fan.y = 0;
        fan.rig.group.rotation.y = Math.atan2(-(this.px - fan.x), -(this.pz - fan.z));

        // Interaction checks when Pegman reaches the chasing fan
        if (Math.abs(this.pz - fan.z) < 2.2 && Math.abs(this.px - fan.x) < 2.1) {
          if (this.py >= 1.45) {
            // Jumped or tricked clean OVER the rabid fan!
            fan.state = 'celebrating';
            fan.stateTimer = 0;
            audioEngine.playFanAutograph();
            this.cash += 100;
            this.lootCash += 100;
            this.score += 750;
            this.spawnShockwave(fan.x, 0.9, fan.z, '#ffbe0b', 4.0);
            this.spawnBurst(
              fan.x,
              1.4,
              fan.z,
              28,
              ['#ff1f8f', '#00f5ff', '#ffbe0b', '#39ff14', '#ffffff'],
              12
            );
            this.pushCallout('🌟 FAN SERVICE LEAP! +$100!', '🌟', '#ffbe0b');
            this.emitHudSnapshot();
          } else if (this.boardActive) {
            // Surfing your Traffic-Sign Board — smooth mid-surf autograph!
            fan.state = 'celebrating';
            fan.stateTimer = 0;
            audioEngine.playFanAutograph();
            this.cash += 120;
            this.lootCash += 120;
            this.score += 900;
            this.speed = Math.min(this.maxBoostSpeed * 1.16 + 8, this.speed + 8);
            this.boostBurstTimer = Math.max(this.boostBurstTimer, 0.75);
            this.flameBoost = Math.max(this.flameBoost, 1.85);
            this.spawnShockwave(fan.x, 0.9, fan.z, '#00f5ff', 4.4);
            this.spawnBurst(
              fan.x,
              1.4,
              fan.z,
              32,
              ['#00f5ff', '#ff1f8f', '#ffe600', '#39ff14'],
              13
            );
            this.pushCallout('✍️ AUTOGRAPHED MID-SURF! +$120!', '✍️', '#00f5ff');
            this.emitHudSnapshot();
          } else {
            // On-foot collision — comedic rabid fan hug stumble!
            fan.state = 'knocked';
            fan.stateTimer = 0;
            audioEngine.playCrash();
            this.applyHazardStumble('😂 RABID FAN HUG! SHAKE EM OFF!', '#ff2a85');
            this.spawnBurst(fan.x, 1.1, fan.z, 22, ['#ff2a85', '#ffbe0b', '#ffffff'], 10);
            this.emitHudSnapshot();
          }
        }
      } else if (fan.state === 'knocked') {
        fan.stateTimer += simDt;
        if (fan.stateTimer < 0.7) {
          fan.x = clamp(fan.x + fan.side * 3.5 * simDt, -8.0, 8.0);
          fan.y = Math.sin((fan.stateTimer / 0.7) * Math.PI) * 1.5;
        } else {
          fan.y = 0;
        }
      }

      fan.rig.group.position.set(fan.x, fan.y, fan.z);
      fan.rig.update(simDt, this.worldTime, fan.state === 'waiting' ? 'chasing' : fan.state);
    }
  }

  private applyHazardStumble(message: string, color: string): boolean {
    if (this.continueInvulnTimer > 0) return false;
    if (this.boardActive) {
      this.explodeBoardSave('💥 BOARD EXPLODED! SAVED YOUR RUN!');
      return false;
    }

    this.bailTimer = 0.44;
    this.activeAnim = 'bail';
    this.activeTrick = null;
    this.speed = Math.max(24, this.speed - 14);
    this.camShake = Math.max(this.camShake, 0.42);
    this.pushCallout(message, '⚠️', color);
    return true;
  }

  private updateRivals(simDt: number, stop: RouteStop): void {
    let aheadCount = 0;
    let snatchableNearby = false;

    // Batch-integrate all AI rivals inside compiled Rust/WebAssembly for zero-GC mobile speed!
    const nr = Math.min(this.rivals.length, 8);
    const useRustRivals = rustPhysics.isReady() && rustPhysics.rivalBuf !== null && nr > 0;
    if (useRustRivals && rustPhysics.rivalBuf) {
      const rBuf = rustPhysics.rivalBuf;
      for (let i = 0; i < nr; i++) {
        const rv = this.rivals[i];
        const b = i * 10;
        rBuf[b] = rv.x;
        rBuf[b + 1] = rv.y;
        rBuf[b + 2] = rv.z;
        rBuf[b + 3] = rv.vy;
        rBuf[b + 4] = rv.speed;
        rBuf[b + 5] = rv.targetX;
        rBuf[b + 6] = rv.laneTimer;
        rBuf[b + 7] = rv.surgeTimer;
        rBuf[b + 8] = rv.surgeCooldown;
        const flags =
          (rv.remotePlayerId ? 1 : 0) |
          (rv.hasBag ? 2 : 0) |
          (rv.snatchFlash > 0 ? 4 : 0) |
          (rv.slowTimer > 0 ? 8 : 0);
        rBuf[b + 9] = flags;
      }
      rustPhysics.stepRivals(
        nr,
        Math.min(this.trafficVehicles.length, 32),
        simDt,
        this.pz,
        this.speed,
        this.baseCruiseSpeed,
        stop.difficulty,
        this.worldTime
      );
      for (let i = 0; i < nr; i++) {
        const rv = this.rivals[i];
        if (rv.remotePlayerId) continue;
        const b = i * 10;
        rv.x = rBuf[b];
        rv.y = rBuf[b + 1];
        rv.z = rBuf[b + 2];
        rv.vy = rBuf[b + 3];
        rv.speed = rBuf[b + 4];
        rv.targetX = rBuf[b + 5];
        rv.laneTimer = rBuf[b + 6];
        rv.surgeTimer = rBuf[b + 7];
        rv.surgeCooldown = rBuf[b + 8];
      }
    }

    for (const r of this.rivals) {
      // ── LIVE MULTIPLAYER HUMAN FRIEND ─────────────────────────────────────
      if (r.remotePlayerId && r.customRig) {
        if (r.remotePacket) {
          const pk = r.remotePacket;
          r.x = lerp(r.x, pk.x, clamp(simDt * 14, 0, 1));
          r.y = lerp(r.y, pk.y, clamp(simDt * 14, 0, 1));
          r.z = lerp(r.z, pk.z, clamp(simDt * 12, 0, 1));
          r.speed = pk.speed;
          r.customRig.group.position.set(r.x, r.y, r.z);
          r.customRig.update({
            dt: simDt,
            time: this.worldTime,
            speedRatio: clamp(r.speed / Math.max(1, this.maxBoostSpeed), 0, 1.3),
            leanX: 0,
            airborne: r.y > 0.25,
            animType: (pk.animType as AnimName) || (pk.boardActive ? 'surf' : 'run'),
            animProgress: pk.animProgress,
            flameBoost: pk.boardActive ? 1.1 : 0.4,
            boardVisible: pk.boardActive,
          });
        } else {
          r.customRig.group.position.set(r.x, r.y, r.z);
          r.customRig.update({
            dt: simDt,
            time: this.worldTime,
            speedRatio: 0.4,
            leanX: 0,
            airborne: false,
            animType: 'run',
            animProgress: 0,
            flameBoost: 0.3,
            boardVisible: false,
          });
        }
        if (r.z < this.pz) aheadCount++;
        continue;
      }

      // ── FRIENDLY BALANCED AI RIVAL RACER (Less Competitive!) ──────────────
      if (r.snatchFlash > 0) r.snatchFlash = Math.max(0, r.snatchFlash - simDt);
      if (r.slowTimer > 0) r.slowTimer = Math.max(0, r.slowTimer - simDt);

      if (!useRustRivals) {
        const relZ = r.z - this.pz;
        const diffFactor = 0.90 + stop.difficulty * 0.015 + r.id * 0.014;
        let targetSpeed = this.baseCruiseSpeed * diffFactor;

        if (r.surgeTimer > 0) {
          r.surgeTimer -= simDt;
          targetSpeed += 4.5 + stop.difficulty * 0.4;
        } else {
          r.surgeCooldown -= simDt;
          if (r.surgeCooldown <= 0) {
            r.surgeTimer = 1.05;
            r.surgeCooldown = 7.2 + ((r.id * 1.37 + Math.abs(Math.sin(this.worldTime))) % 3.2);
          }
        }

        if (relZ > 30) {
          targetSpeed = Math.max(targetSpeed, this.speed * 1.03);
        } else if (relZ < -12) {
          targetSpeed = Math.min(targetSpeed, Math.max(this.baseCruiseSpeed * 0.90, this.speed * 0.85));
        } else if (Math.abs(relZ) < 10 && r.hasBag) {
          targetSpeed = lerp(targetSpeed, this.speed * 0.94, 0.35);
        }

        if (r.snatchFlash > 0) targetSpeed *= 0.82;
        if (r.slowTimer > 0) targetSpeed *= 0.56;

        r.speed = lerp(r.speed, targetSpeed, clamp(simDt * 3.4, 0, 1));
        r.z -= r.speed * simDt;

        r.laneTimer -= simDt;
        const lanes = [-4.2, 0, 4.2];
        const blockedByTraffic = this.trafficVehicles.some(
          (tv) => !tv.blasted && Math.abs(tv.x - r.targetX) < 1.8 && r.z - tv.z > -3 && r.z - tv.z < 34
        );
        if (blockedByTraffic || r.laneTimer <= 0) {
          r.laneTimer = blockedByTraffic
            ? 0.75
            : 1.5 + ((r.id * 0.73 + Math.abs(Math.sin(this.worldTime))) % 1.8);
          const safeLanes = lanes.filter(
            (lx) =>
              !this.trafficVehicles.some(
                (tv) => !tv.blasted && Math.abs(tv.x - lx) < 1.8 && r.z - tv.z > -3 && r.z - tv.z < 34
              )
          );
          const pool = safeLanes.length > 0 ? safeLanes : lanes;
          r.targetX =
            pool[Math.floor((Math.sin(this.worldTime * 2.1 + r.id * 3.7) * 0.5 + 0.5) * pool.length) % pool.length];
        }
        r.x = lerp(r.x, r.targetX, clamp(simDt * 4.2, 0, 1));

        if (r.y > 0 || r.vy > 0) {
          r.vy -= 28 * simDt;
          r.y += r.vy * simDt;
          if (r.y < 0) {
            r.y = 0;
            r.vy = 0;
          }
        }
      }

      // AI Rival grabs Track Item Pickups in their lane!
      if (!r.heldItem) {
        for (const ti of this.trackItems) {
          if (ti.collected) continue;
          if (Math.abs(r.z - ti.z) < 2.4 && Math.abs(r.x - ti.x) < 2.2) {
            ti.collected = true;
            ti.mesh.visible = false;
            r.heldItem = ti.type;
            r.itemCooldown = 0.7;
            break;
          }
        }
      }

      // AI Rival uses held item ONLY when another racer (player or rival) is in the EXACT SAME LANE!
      if (r.itemCooldown > 0) r.itemCooldown -= simDt;
      if (r.heldItem && r.itemCooldown <= 0) {
        const rLane = getLaneFromX(r.x);
        const rLaneX = this.laneXs[rLane + 1];
        const targets: Array<{ lane: -1 | 0 | 1; z: number }> = [
          { lane: this.currentLane, z: this.pz },
          ...this.rivals
            .filter((o) => o.id !== r.id)
            .map((o) => ({ lane: getLaneFromX(o.x), z: o.z })),
        ];

        if (r.heldItem === 'shock_sign') {
          // Throw forward ONLY if someone is ahead in the EXACT SAME LANE!
          const hasAheadSameLane = targets.some((t) => t.lane === rLane && r.z - t.z > 6 && r.z - t.z < 58);
          if (hasAheadSameLane) {
            const typeToUse = r.heldItem;
            r.heldItem = null;
            r.itemCooldown = 2.6;
            this.spawnItemAction(`rival_${r.id}`, typeToUse, rLane, rLaneX, r.z, r.speed);
          }
        } else {
          // Drop behind ONLY if someone is trailing in the EXACT SAME LANE!
          const hasBehindSameLane = targets.some((t) => t.lane === rLane && t.z - r.z > 4 && t.z - r.z < 38);
          if (hasBehindSameLane) {
            const typeToUse = r.heldItem;
            r.heldItem = null;
            r.itemCooldown = 2.6;
            this.spawnItemAction(`rival_${r.id}`, typeToUse, rLane, rLaneX, r.z, r.speed);
          }
        }
      }

      // Launch cleanly over kicker, mega, and huge_boost highway ramps!
      for (const ramp of this.ramps) {
        if ((ramp.type === 'kicker' || ramp.type === 'mega' || ramp.type === 'huge_boost') && r.y <= 0.05) {
          if (Math.abs(r.z - ramp.z) < 2.8 && Math.abs(r.x - ramp.x) < ramp.width * 0.58) {
            r.vy = ramp.type === 'huge_boost' ? 16 : ramp.type === 'mega' ? 13 : 10;
            r.speed += ramp.type === 'huge_boost' ? 4 : 2;
            break;
          }
        }
      }

      r.rig.group.position.set(r.x, Math.max(r.y, this.getHillHeightAt(r.z)), r.z);
      r.rig.update(simDt, this.worldTime, r.hasBag);

      if (r.z < this.pz) {
        aheadCount++;
      }

      // Check Rival Snatch range
      if (r.hasBag) {
        const dist = Math.hypot(this.px - r.x, this.pz - r.z);
        if (dist <= 4.6) {
          snatchableNearby = true;
          if (dist <= 2.55 && (this.boostBurstTimer > 0 || this.airborne)) {
            this.performRivalSnatch(r);
          }
        }
      }
    }

    this.currentPlace = aheadCount + 1;
    this.nearbyRivalSnatchable = snatchableNearby;
  }

  private trySnatchNearbyRival(): boolean {
    let closest: RivalState | null = null;
    let bestDist = 4.8;

    for (const r of this.rivals) {
      if (!r.hasBag) continue;
      const dist = Math.hypot(this.px - r.x, this.pz - r.z);
      if (dist < bestDist) {
        bestDist = dist;
        closest = r;
      }
    }

    if (!closest) return false;
    this.performRivalSnatch(closest);
    return true;
  }

  private performRivalSnatch(rival: RivalState): void {
    rival.hasBag = false;
    rival.snatchFlash = 1.0;
    this.rivalsSnatched += 1;
    this.cash += 180;
    this.score += 1500;
    this.boostMeter = clamp(this.boostMeter + 32, 0, 100);
    this.boostBurstTimer = 1.3;
    const effectiveMaxBoost = this.maxBoostSpeed * (this.boardActive ? 1.16 : 1.0);
    this.speed = Math.min(effectiveMaxBoost + 10, this.speed + 14);
    this.flameBoost = 2.25;
    this.highlightFlagTimer = 1.6;
    this.camShake = Math.max(this.camShake, 0.36);

    // Trigger electric lightning tether arc!
    this.tetherStart.set(this.px, this.py + 1.25, this.pz);
    this.tetherEnd.set(rival.x, rival.y + 1.25, rival.z);
    this.tetherTimer = 0.45;
    this.updateLightningTether();

    audioEngine.playRivalSteal();
    this.pushCallout('⚡ RIVAL LOOT SNATCHED! +$180', '⚡', '#39ff14');
    this.spawnShockwave(rival.x, rival.y + 1.0, rival.z, '#39ff14', 4.0);
    this.spawnBurst(rival.x, rival.y + 1.2, rival.z, 30, ['#39ff14', '#00f5ff', '#ffe600', '#ffffff'], 13);
    this.emitHudSnapshot();
  }

  private updateLightningTether(): void {
    if (!this.tetherLine) return;
    this.tetherLine.visible = true;
    const posAttr = this.tetherLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = posAttr.count;
    this.tetherStart.set(this.px, this.py + 1.25, this.pz);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const jitter = Math.sin(t * Math.PI) * 0.65;
      const x = lerp(this.tetherStart.x, this.tetherEnd.x, t) + (Math.random() - 0.5) * jitter;
      const y = lerp(this.tetherStart.y, this.tetherEnd.y, t) + (Math.random() - 0.5) * jitter;
      const z = lerp(this.tetherStart.z, this.tetherEnd.z, t) + (Math.random() - 0.5) * jitter;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  }

  private triggerWinSlowMo(stop: RouteStop): void {
    // Bank any remaining aerial combo at the line!
    if (this.comboCount > 0 && this.comboPoints > 0) {
      this.score += this.comboPoints;
      this.tricksLanded += this.comboCount;
      this.bestCombo = Math.max(this.bestCombo, this.comboCount);
      this.comboCount = 0;
      this.comboPoints = 0;
    }

    // Auto-deploy Traffic-Sign Board for the glorious slow-mo victory dance!
    this.boardActive = true;
    this.rabidFanAlert = null;
    this.rabidFanAlertTimer = 0;

    this.phase = 'win_slowmo';
    this.timeScale = 0.28;
    this.winTimer = 0;
    this.winFireworkTimer = 0.05;
    this.slowMoTimer = 0;
    this.highlightFlagTimer = 3.5;
    this.winOrbitAngle = 0.35;

    audioEngine.setIntensity('win');
    audioEngine.playWinFanfare();

    const ordinal = this.currentPlace === 1 ? '1ST PLACE!' : this.currentPlace === 2 ? '2ND PLACE!' : this.currentPlace === 3 ? '3RD PLACE!' : '4TH PLACE!';
    this.pushCallout(`FINISH! ${ordinal}`, '🏆', '#ffd700');
    this.gpsBanner = `${stop.city.toUpperCase()}, ${stop.code} COMPLETE • SLOW-MO VICTORY!`;
    this.spawnShockwave(this.px, 0.8, -this.courseLength, '#ffd700', 8.0);
    this.spawnBurst(this.px, 3.0, -this.courseLength, 48, ['#ffd700', '#00f5ff', '#ff007f', '#39ff14'], 16);
    this.emitHudSnapshot();
  }

  private finalizeRunResult(stop: RouteStop): RunResult {
    const placeBonus = this.currentPlace === 1 ? 150 : this.currentPlace === 2 ? 75 : 25;
    const scoreCash = Math.round(this.score * 0.015);
    const totalCashEarned =
      stop.rewardCash +
      this.coinCash +
      this.lootCash +
      this.rivalsSnatched * 180 +
      placeBonus +
      scoreCash;

    let stars: 1 | 2 | 3 = 1;
    if (
      this.currentPlace === 1 &&
      (this.score >= 11000 || this.relicSnatched || this.elapsed <= stop.parTime)
    ) {
      stars = 3;
    } else if (this.currentPlace <= 2 || this.score >= 6500) {
      stars = 2;
    }

    let rank: RunResult['rank'] = 'C';
    if (this.currentPlace === 1 && this.score >= 15500 && (this.relicSnatched || this.rivalsSnatched >= 1)) {
      rank = 'S+';
    } else if (this.currentPlace === 1 && this.score >= 10500) {
      rank = 'S';
    } else if (this.currentPlace <= 2 && this.score >= 7000) {
      rank = 'A';
    } else if (this.score >= 4000 || this.currentPlace <= 3) {
      rank = 'B';
    }

    const replay = this.recorder.finalize(this.score, this.currentPlace);

    return {
      stop,
      place: this.currentPlace,
      totalRacers: 4,
      timeSeconds: Number(this.elapsed.toFixed(2)),
      score: Math.round(this.score),
      cashEarned: totalCashEarned,
      tricksLanded: this.tricksLanded,
      bestCombo: this.bestCombo,
      lootSnatched: this.snatchLootCount,
      rivalsSnatched: this.rivalsSnatched,
      relicSnatched: this.relicSnatched,
      rank,
      stars,
      replay,
    };
  }

  // ==========================================================================
  // Environment Scrolling, Camera & Particles
  // ==========================================================================

  private updateEnvironmentFollow(focusZ: number, dt: number): void {
    // Keep sky dome, stars & outrun sun anchored to focusZ so horizon stays infinite
    if (this.skyDome) {
      this.skyDome.position.set(0, 0, focusZ);
    }
    if (this.starsMesh) {
      this.starsMesh.position.set(0, 0, focusZ);
    }
    if (this.outrunSun) {
      this.outrunSun.position.set(0, 104, focusZ - 480);
      const uTime = (this.outrunSun.material as THREE.ShaderMaterial).uniforms.uTime;
      if (uTime) uTime.value += dt;
    }
    if (this.dirLight) {
      this.dirLight.position.set(18, 36, focusZ + 24);
    }

    // Endless highway asphalt & outer synthwave grid scrolling
    if (this.roadMesh && this.roadTexture) {
      this.roadMesh.position.z = focusZ - 180;
      const repeatY = 30;
      const roadLen = 520;
      this.roadTexture.offset.y = (-focusZ / roadLen) * repeatY;
    }
    if (this.sideGroundMesh && this.sideGridTex) {
      this.sideGroundMesh.position.z = focusZ - 180;
      this.sideGridTex.offset.y = (-focusZ / 520) * 48;
    }

    // Recycle streetlamps cleanly around focusZ
    const lampSpan = this.lampPool.length * 44;
    for (const lp of this.lampPool) {
      while (lp.z > focusZ + 38) {
        lp.z -= lampSpan;
      }
      while (lp.z < focusZ - lampSpan + 38) {
        lp.z += lampSpan;
      }
      lp.group.position.z = lp.z;
    }

    // Recycle roadside landmark scenery cleanly around focusZ
    const scenerySpan = (this.sceneryPool.length / 2) * 48;
    for (const sc of this.sceneryPool) {
      while (sc.z > focusZ + 44) {
        sc.z -= scenerySpan;
      }
      while (sc.z < focusZ - scenerySpan + 44) {
        sc.z += scenerySpan;
      }
      sc.mesh.position.z = sc.z;
    }

    // Distance-cull walls & hills so distant geometry costs zero mobile GPU draw calls!
    const envCullFar = this.isMobileDevice ? 220 : 320;
    for (let i = 0; i < this.wallBuildings.length; i++) {
      const wb = this.wallBuildings[i];
      const dz = wb.centerZ - focusZ;
      wb.mesh.visible = dz < 140 && dz > -envCullFar;
    }
    for (let i = 0; i < this.highwayHills.length; i++) {
      const hh = this.highwayHills[i];
      const dz = hh.z - focusZ;
      hh.mesh.visible = dz < 120 && dz > -envCullFar;
    }

    // Animate bustling crowds, traffic, sky-train, searchlights, blimp & parallax skyline
    this.livingWorld?.update(dt, this.worldTime, focusZ, this.inSnatchZone);
  }

  private updateBiome(runProgress: number, dt: number): void {
    const idx = Math.min(BIOMES.length - 1, Math.floor(runProgress * BIOMES.length));
    const b = BIOMES[idx];
    if (idx !== this.biomeIndex) {
      this.biomeIndex = idx;
      this.gpsBanner = `${b.emoji} ENTERING ${b.name}`;
      this.gpsBannerTimer = 3.0;
      audioEngine.playSectionShift();
    }
    const k = 1 - Math.exp(-dt * 0.9);
    const tmp = this.biomeTmp;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(tmp.set(b.skyHorizon), k);
    }
    if (this.scene.fog) {
      (this.scene.fog as THREE.FogExp2).color.lerp(tmp.set(b.fog), k);
    }
    if (this.hemiLight) {
      this.hemiLight.color.lerp(tmp.set(b.hemiSky), k);
      this.hemiLight.groundColor.lerp(tmp.set(b.hemiGround), k);
    }
    if (this.skyDome) {
      const u = (this.skyDome.material as THREE.ShaderMaterial).uniforms;
      (u.uTopColor.value as THREE.Color).lerp(tmp.set(b.skyTop), k);
      (u.uHorizonColor.value as THREE.Color).lerp(tmp.set(b.skyHorizon), k);
    }
    if (this.sideGroundMesh) {
      (this.sideGroundMesh.material as THREE.MeshBasicMaterial).color.lerp(tmp.set(b.ground), k);
    }
  }

  private updateCameraRun(realDt: number): void {
    const speedRatio = clamp(this.speed / this.maxBoostSpeed, 0, 1.3);
    const isSlowMo = this.slowMoTimer > 0;

    // Dramatic zoom-in & side sweep during Mega Ramp / Legend Trick Bullet Time!
    const distZ = isSlowMo ? 7.0 : 8.8 + speedRatio * 1.4;
    const heightY = isSlowMo ? 2.9 + this.py * 0.72 : 4.25 + this.py * 0.68;
    const sideOffset = isSlowMo ? Math.sin(this.worldTime * 3.0) * 2.4 : this.px * 0.68;

    const desiredPos = new THREE.Vector3(
      isSlowMo ? this.px + sideOffset : sideOffset,
      heightY,
      this.pz + distZ
    );
    const desiredLook = new THREE.Vector3(
      this.px * 0.85,
      this.py + 1.35,
      this.pz - (isSlowMo ? 2.5 : 16.0)
    );

    const smooth = 1 - Math.exp(-realDt * (isSlowMo ? 7.0 : 8.0));
    this.camPos.lerp(desiredPos, smooth);
    this.camLook.lerp(desiredLook, 1 - Math.exp(-realDt * 10));

    // FOV speed warp!
    const targetFov = isSlowMo
      ? 56
      : 64 + speedRatio * 13 + (this.boostBurstTimer > 0 ? 7 : 0);
    this.camFov = lerp(this.camFov, targetFov, clamp(realDt * 6, 0, 1));
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();

    // Camera impact shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.camShake > 0.005) {
      shakeX = (Math.random() - 0.5) * this.camShake * 1.1;
      shakeY = (Math.random() - 0.5) * this.camShake * 1.1;
      this.camShake = Math.max(0, this.camShake - realDt * 1.8);
    }

    // Stylish subtle camera bank roll during sideways Skyscraper Wall-Runs!
    const camRoll = this.wallRunTilt * 0.16;
    this.camera.up.set(Math.sin(camRoll), Math.cos(camRoll), 0);
    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    size: number,
    gravity: number,
    hexColor: string
  ): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(x, y, z);
        p.vel.set(vx, vy, vz);
        p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        p.rotVel.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
        p.life = maxLife;
        p.maxLife = maxLife;
        p.size = size;
        p.gravity = gravity;
        p.color.set(hexColor);
        return;
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    palette: string[],
    speed: number
  ): void {
    const isChaseCam = this.phase === 'racing' || this.phase === 'snatch_zone' || this.phase === 'countdown';
    const safeZ = isChaseCam ? Math.min(z, this.pz) : z;
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speed * (0.4 + Math.random() * 0.75);
      const vx = Math.sin(phi) * Math.cos(theta) * spd;
      const vy = Math.abs(Math.cos(phi)) * spd + 2.2;
      const rawVz = Math.sin(phi) * Math.sin(theta) * spd;
      const vz = isChaseCam ? Math.min(rawVz, 2.0) : rawVz;
      const col = palette[i % palette.length];
      this.spawnParticle(
        x,
        y,
        safeZ,
        vx,
        vy,
        vz,
        0.44 + Math.random() * 0.38,
        0.42 + Math.random() * 0.52,
        15,
        col
      );
    }
  }

  private spawnShockwave(x: number, y: number, z: number, hexColor: string, maxScale: number): void {
    for (const sw of this.shockwaves) {
      if (!sw.active) {
        sw.active = true;
        sw.life = 0.44;
        sw.maxLife = 0.44;
        sw.maxScale = maxScale;
        sw.mat.color.set(hexColor);
        sw.mat.opacity = 0.9;
        sw.mesh.position.set(x, y, z);
        sw.mesh.scale.setScalar(0.35);
        sw.mesh.visible = true;
        return;
      }
    }
  }

  private updateParticles(dt: number): void {
    if (this.particleMesh) {
      let dirty = false;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        dirty = true;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          this.dummyObj.position.set(0, -999, 0);
          this.dummyObj.scale.setScalar(0.0001);
          this.dummyObj.updateMatrix();
          this.particleMesh.setMatrixAt(i, this.dummyObj.matrix);
          continue;
        }
        p.vel.y -= p.gravity * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.rot.x += p.rotVel.x * dt;
        p.rot.y += p.rotVel.y * dt;
        p.rot.z += p.rotVel.z * dt;

        const lifeRatio = clamp(p.life / p.maxLife, 0, 1);
        this.dummyObj.position.copy(p.pos);
        this.dummyObj.rotation.copy(p.rot);
        this.dummyObj.scale.setScalar(p.size * lifeRatio);
        this.dummyObj.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummyObj.matrix);
        this.particleMesh.setColorAt(i, p.color);
      }
      if (dirty) {
        this.particleMesh.instanceMatrix.needsUpdate = true;
        if (this.particleMesh.instanceColor) {
          this.particleMesh.instanceColor.needsUpdate = true;
        }
      }
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      const scale = lerp(0.35, sw.maxScale, 1 - Math.pow(1 - progress, 2));
      sw.mesh.scale.setScalar(scale);
      sw.mat.opacity = (1 - progress) * 0.85;
    }
  }

  // ==========================================================================
  // Replay Recording & Replay Studio Playback
  // ==========================================================================

  private captureReplayFrame(): void {
    const animProgress =
      this.activeTrick || this.activeAnim === 'board_deploy'
        ? clamp(this.animTimer / Math.max(0.05, this.animDuration), 0, 1)
        : this.activeAnim === 'win_dance'
          ? (this.winTimer * 0.6) % 1
          : 0;

    const frame: ReplayFrame = {
      t: this.elapsed + (this.phase === 'win_slowmo' ? this.winTimer : 0),
      px: this.px,
      py: this.py,
      pz: this.pz,
      rx: 0,
      ry: 0,
      rz: 0,
      boardTilt: this.boardTilt,
      boardActive: this.boardActive || this.phase === 'win_slowmo',
      speed: this.speed,
      airborne: this.airborne,
      animType: this.activeAnim,
      animProgress,
      flameBoost: this.flameBoost,
      inSnatchZone: this.inSnatchZone,
      isHighlight: this.highlightFlagTimer > 0 || this.slowMoTimer > 0 || this.phase === 'win_slowmo',
      rivals: this.rivals.map((r) => ({
        x: r.x,
        y: r.y,
        z: r.z,
        hasBag: r.hasBag,
      })),
      callout: this.pendingReplayCallout,
    };
    this.pendingReplayCallout = undefined;
    this.recorder.capture(frame);
  }

  private updateReplay(realDt: number): void {
    const frame = this.replayPlayer.update(realDt);
    if (!frame) return;

    const state = this.replayPlayer.getState();
    const effDt = state.playing ? realDt * state.speed : 0;
    this.worldTime += effDt;

    this.applyReplayFrame(frame, effDt);
    this.updateReplayCamera(frame, realDt);

    this.hudEmitTimer += realDt;
    if (this.hudEmitTimer >= 0.04) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private applyReplayFrame(frame: ReplayFrame, dt: number): void {
    this.elapsed = frame.t;
    this.px = frame.px;
    this.py = frame.py;
    this.pz = frame.pz;
    this.speed = frame.speed;
    this.airborne = frame.airborne;
    this.inSnatchZone = frame.inSnatchZone;
    this.flameBoost = frame.flameBoost;
    this.activeAnim = frame.animType;
    this.boardActive = frame.boardActive ?? true;

    if (this.playerRig) {
      this.playerRig.group.position.set(frame.px, frame.py, frame.pz);
      this.playerRig.group.rotation.set(frame.rx, frame.ry, frame.rz);
      this.playerRig.update({
        dt,
        time: this.worldTime,
        speedRatio: clamp(frame.speed / 72, 0, 1.3),
        leanX: frame.boardTilt,
        airborne: frame.airborne,
        animType: frame.animType,
        animProgress: frame.animProgress,
        flameBoost: frame.flameBoost,
        isWinning: frame.animType === 'win_dance',
        boardVisible: frame.boardActive ?? true,
      });
    }

    let ahead = 0;
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      const rf = frame.rivals[i];
      if (rf) {
        r.x = rf.x;
        r.y = rf.y;
        r.z = rf.z;
        r.hasBag = rf.hasBag;
        r.rig.group.position.set(rf.x, rf.y, rf.z);
        r.rig.update(dt, this.worldTime, rf.hasBag);
        if (rf.z < frame.pz) ahead++;
      }
    }
    this.currentPlace = ahead + 1;

    // Subtle replay particles (flame trail & victory fireworks) only when playing
    if (dt > 0) {
      if (frame.flameBoost > 0.7 && Math.random() < 0.45) {
        const cols = this.resolvedGear?.hair.flamePalette ?? ['#fff7b2', '#ff8c00', '#ff2200'];
        this.spawnParticle(
          frame.px + (Math.random() - 0.5) * 0.35,
          frame.py + 1.8,
          frame.pz - 0.08,
          (Math.random() - 0.5) * 1.4,
          1.2,
          Math.min(frame.speed * 0.08, 3.0),
          0.35,
          0.85,
          -2,
          cols[Math.floor(Math.random() * cols.length)]
        );
      }
      if (frame.animType === 'win_dance' && Math.random() < 0.08) {
        this.spawnBurst(
          frame.px + (Math.random() - 0.5) * 16,
          7 + Math.random() * 6,
          frame.pz - 4 + (Math.random() - 0.5) * 8,
          18,
          ['#ffd700', '#00f5ff', '#ff007f', '#39ff14'],
          12
        );
      }

      // Animate spinning coins, board pickups, patrolling drones & cheering fans in replay
      for (const c of this.coins) {
        if (Math.abs(c.z - frame.pz) < 120) {
          c.mesh.rotation.y = this.worldTime * 3.2 + c.phase;
        }
      }
      for (const bp of this.boardPickups) {
        if (Math.abs(bp.z - frame.pz) < 160) {
          const ud = bp.mesh.userData as {
            boardHolder?: THREE.Group;
            outerRing?: THREE.Group;
            innerRing?: THREE.Mesh;
          };
          if (ud.boardHolder) {
            ud.boardHolder.rotation.y = this.worldTime * 2.2 + bp.phase;
          }
          if (ud.outerRing) {
            ud.outerRing.rotation.z = this.worldTime * 1.9 + bp.phase;
            ud.outerRing.rotation.y = this.worldTime * 1.1 + bp.phase;
          }
          if (ud.innerRing) {
            ud.innerRing.rotation.x = this.worldTime * 2.4 + bp.phase;
            ud.innerRing.rotation.y = -this.worldTime * 1.7 + bp.phase;
          }
        }
      }
      for (const fan of this.rabidFans) {
        if (Math.abs(fan.z - frame.pz) < 150) {
          fan.rig.update(dt, this.worldTime, 'chasing');
        }
      }
      for (const d of this.drones) {
        if (Math.abs(d.z - frame.pz) < 140) {
          d.x = clamp(d.baseX + Math.sin(this.worldTime * d.speed + d.phase) * d.range, -6.8, 6.8);
          d.mesh.position.set(d.x, d.y, d.z);
        }
      }
      this.updateParticles(dt);
    }

    if (frame.callout && frame.callout !== this.lastCallout?.text) {
      this.calloutId++;
      this.lastCallout = {
        text: frame.callout,
        emoji: frame.animType === 'win_dance' ? '🏆' : '🎬',
        color: '#00f5ff',
        id: this.calloutId,
      };
    }

    this.updateEnvironmentFollow(frame.pz, dt);
  }

  private getReplayCameraTargets(frame: ReplayFrame): { pos: THREE.Vector3; look: THREE.Vector3; fov: number } {
    const mode = this.replayPlayer.getState().cameraMode;

    switch (mode) {
      case 'chase':
        return {
          pos: new THREE.Vector3(frame.px * 0.72, frame.py + 3.9, frame.pz + 8.8),
          look: new THREE.Vector3(frame.px, frame.py + 1.4, frame.pz - 14),
          fov: 68,
        };
      case 'low_hero':
        return {
          pos: new THREE.Vector3(frame.px + 3.9, frame.py + 1.35, frame.pz - 4.4),
          look: new THREE.Vector3(frame.px, frame.py + 1.25, frame.pz),
          fov: 54,
        };
      case 'top_map':
        return {
          pos: new THREE.Vector3(frame.px * 0.3, frame.py + 28, frame.pz + 12),
          look: new THREE.Vector3(frame.px * 0.5, 0, frame.pz - 18),
          fov: 60,
        };
      case 'orbit':
      default: {
        const r = 7.8;
        return {
          pos: new THREE.Vector3(
            frame.px + Math.sin(this.replayOrbitAngle) * r,
            frame.py + 2.8 + Math.sin(this.replayOrbitAngle * 1.5) * 0.65,
            frame.pz + Math.cos(this.replayOrbitAngle) * r
          ),
          look: new THREE.Vector3(frame.px, frame.py + 1.35, frame.pz),
          fov: 60,
        };
      }
    }
  }

  private snapReplayCamera(frame: ReplayFrame): void {
    const t = this.getReplayCameraTargets(frame);
    this.camPos.copy(t.pos);
    this.camLook.copy(t.look);
    this.camFov = t.fov;
    this.camera.fov = t.fov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  private updateReplayCamera(frame: ReplayFrame, realDt: number): void {
    const state = this.replayPlayer.getState();
    if (state.cameraMode === 'orbit') {
      this.replayOrbitAngle += realDt * 0.58;
    }
    const target = this.getReplayCameraTargets(frame);
    this.camPos.lerp(target.pos, clamp(realDt * 8.0, 0, 1));
    this.camLook.lerp(target.look, clamp(realDt * 10.0, 0, 1));
    this.camFov = lerp(this.camFov, target.fov, clamp(realDt * 6.0, 0, 1));
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  // ==========================================================================
  // HUD Snapshot & Callout Helpers
  // ==========================================================================

  private pushCallout(text: string, emoji: string, color: string): void {
    this.calloutId++;
    this.lastCallout = { text, emoji, color, id: this.calloutId };
    this.calloutTimer = 1.65;
    this.pendingReplayCallout = text;
  }

  private emitHudSnapshot(): void {
    const stop = this.currentStop;
    if (!stop) return;

    const progress = clamp(-this.pz / Math.max(1, this.courseLength), 0, 1);
    const distanceLeft = Math.max(0, Math.round(stop.distanceMeters * 2 * (1 - progress)));
    const nextCpName =
      this.checkpointIndex < this.checkpointNames.length
        ? this.checkpointNames[this.checkpointIndex]
        : `${stop.city.toUpperCase()} FINISH ARCH`;

    const replayInfo = this.activeMode === 'replay' ? this.replayPlayer.getState() : undefined;
    const savedReplay = this.activeMode === 'replay' ? this.replayPlayer.getReplay() : null;

    const snapshot: HudSnapshot = {
      phase: this.phase,
      countdownValue: Math.max(0, Math.ceil(this.countdownTimer)),
      stop,
      progress,
      distanceLeft,
      checkpointIndex: this.checkpointIndex,
      totalCheckpoints: this.checkpointZs.length,
      nextCheckpointName: nextCpName,
      speedKmh: Math.round(this.speed * 2.85),
      place: this.currentPlace,
      totalRacers: 4,
      score: Math.round(this.activeMode === 'replay' && savedReplay ? savedReplay.score : this.score),
      cash: Math.round(this.cash),
      elapsed: Number(this.elapsed.toFixed(2)),
      airborne: this.airborne,
      airTime: Number(this.airTime.toFixed(2)),
      boardActive: this.boardActive,
      specialBoardType: this.specialBoardType,
      boardsCollected: this.boardsCollected,
      boardTimeLeft: Number(this.boardTimeLeft.toFixed(2)),
      boardMaxTime: this.boardMaxTime,
      boardShieldReady: this.boardShieldReady,
      heldItem: this.heldItem,
      chaserActive: this.chaserActive,
      stumbleWindowLeft: Number(this.stumbleWindowLeft.toFixed(2)),
      continueSecondsLeft: Number(this.continueSecondsLeft.toFixed(1)),
      continueReason: this.continueReason,
      multiplayerRoomCode: multiplayerManager.getSnapshot().roomCode,
      multiplayerPeerCount: multiplayerManager.getSnapshot().members.length,
      rabidFanAlert: this.rabidFanAlert,
      comboCount: this.comboCount,
      comboPoints: Math.round(this.comboPoints),
      comboBuffer: [...this.comboBuffer],
      activeTrick: this.activeTrick,
      lastCallout: this.lastCallout,
      inSnatchZone: this.inSnatchZone,
      inBonusSidetrack: this.inBonusSidetrack,
      courseZoneName: this.courseZoneName,
      coinStreak: this.coinStreak,
      snatchLootCount: this.snatchLootCount,
      rivalsSnatched: this.rivalsSnatched,
      relicSnatched: this.relicSnatched,
      nearbyRivalSnatchable: this.nearbyRivalSnatchable,
      boostMeter: Math.round(this.boostMeter),
      slowMoActive: this.slowMoTimer > 0 || this.phase === 'win_slowmo',
      gpsBanner: this.gpsBanner,
      replayState: replayInfo,
    };

    this.callbacks.onHudUpdate(snapshot);
  }
}
