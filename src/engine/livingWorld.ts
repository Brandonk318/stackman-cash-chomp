import * as THREE from 'three';
import type { LandmarkStyle, RouteStop } from '../types';

// ============================================================================
// Deterministic PRNG & Color Helpers
// ============================================================================

function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wraps a world Z coordinate smoothly into [focusZ - span + behind, focusZ + behind] in either direction. */
function wrapZ(z: number, focusZ: number, span: number, behind: number): number {
  const maxZ = focusZ + behind;
  const minZ = maxZ - span;
  let out = z;
  while (out > maxZ) out -= span;
  while (out < minZ) out += span;
  return out;
}

// ============================================================================
// Internal Pool Record Types
// ============================================================================

interface GuardrailSegment {
  group: THREE.Group;
  z: number;
  index: number;
}

interface CrowdPlatform {
  group: THREE.Group;
  side: -1 | 1;
  z: number;
  kind: 'grandstand' | 'deck';
  wooferRings: THREE.Mesh[];
}

interface SpectatorEntry {
  platformIndex: number;
  localX: number;
  localY: number;
  localZ: number;
  side: -1 | 1;
  phase: number;
  jumpSpeed: number;
  jumpAmp: number;
  waveSpeed: number;
  scale: number;
  baseStickColor: THREE.Color;
}

interface CameraFlashState {
  spectatorIndex: number;
  timer: number;
  duration: number;
  cooldown: number;
}

interface BillboardItem {
  group: THREE.Group;
  z: number;
  side: -1 | 1;
  phase: number;
  accentMats: THREE.MeshBasicMaterial[];
  baseColors: THREE.Color[];
}

interface TrafficCar {
  group: THREE.Group;
  side: -1 | 1;
  laneX: number;
  z: number;
  velZ: number; // negative = forward (-Z), positive = oncoming (+Z)
  bobPhase: number;
  underglowMat: THREE.MeshBasicMaterial;
}

interface MonorailPylon {
  group: THREE.Group;
  z: number;
}

interface SearchlightBeam {
  pivot: THREE.Group;
  baseGroup: THREE.Group;
  z: number;
  side: -1 | 1;
  phase: number;
  speedX: number;
  speedZ: number;
  coneMat: THREE.MeshBasicMaterial;
  baseOpacity: number;
}

interface SkylineCluster {
  group: THREE.Group;
  side: -1 | 1;
  anchorZ: number; // recycled against focusZ * parallaxFactor
  parallaxFactor: number;
  span: number;
  behind: number;
  beacons: THREE.Mesh[];
  phase: number;
}

interface BillboardSpec {
  id: string;
  headline: string;
  subline: string;
  badge: string;
  primary: string;
  secondary: string;
  motif: 'equalizer' | 'chevrons' | 'diner' | 'starburst' | 'fiesta' | 'usa' | 'surf';
}

// ============================================================================
// LivingWorld: Bustling Electric Neon Street-Festival & Moving Backgrounds
// ============================================================================

export class LivingWorld {
  private readonly worldGroup: THREE.Group;
  private readonly stop: RouteStop;
  private readonly root: THREE.Group;
  private readonly rng: () => number;

  // Resource tracking for airtight dispose()
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly billboardTexCache = new Map<string, THREE.CanvasTexture>();
  private disposed = false;

  // Palette colors (saturated, bloom-safe)
  private readonly primaryCol: THREE.Color;
  private readonly secondaryCol: THREE.Color;
  private readonly festivalPalette: THREE.Color[];

  // Shared scratch objects (zero per-frame GC allocations)
  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();
  private readonly snatchGold = new THREE.Color('#ffbe0b');
  private readonly snatchPink = new THREE.Color('#ff1e8a');

  // 1. Guardrails & Festival String Lights
  private guardrailSegments: GuardrailSegment[] = [];
  private guardrailSpan = 0;
  private guardrailLedMatA!: THREE.MeshBasicMaterial;
  private guardrailLedMatB!: THREE.MeshBasicMaterial;
  private festoonBulbInst!: THREE.InstancedMesh;
  private festoonBulbCount = 0;
  private festoonBulbMeta: Array<{ segIndex: number; side: -1 | 1; localX: number; localY: number; localZ: number; colorIndex: number }> = [];

  // 2. Cheering Crowd Grandstands, Sidewalk Decks & 168 Instanced Spectators
  private crowdPlatforms: CrowdPlatform[] = [];
  private crowdSpan = 0;
  private spectators: SpectatorEntry[] = [];
  private specBodyInst!: THREE.InstancedMesh;
  private specHeadInst!: THREE.InstancedMesh;
  private specStickInst!: THREE.InstancedMesh;
  private flashInst!: THREE.InstancedMesh;
  private flashes: CameraFlashState[] = [];

  // 3. Animated Roadside Neon Billboards
  private billboards: BillboardItem[] = [];
  private billboardSpan = 0;

  // 4. Parallel Service Highways, 12 Synthwave Cars & Elevated Sky-Train
  private serviceRoadLeft!: THREE.Mesh;
  private serviceRoadRight!: THREE.Mesh;
  private serviceRoadTex!: THREE.CanvasTexture;
  private trafficCars: TrafficCar[] = [];
  private trafficSpan = 360;

  private monorailTrack!: THREE.Group;
  private monorailPylons: MonorailPylon[] = [];
  private monorailPylonSpan = 0;
  private skyTrainGroup!: THREE.Group;
  private skyTrainZ = -180;
  private skyTrainSide: -1 | 1 = -1;
  private skyTrainSpeed = -46; // glides swiftly forward along -Z

  // 5. Sweeping Concert Sky Searchlights & Floating Neon Tour Blimp
  private searchlights: SearchlightBeam[] = [];
  private searchlightSpan = 0;
  private blimpGroup!: THREE.Group;
  private blimpBeacons: THREE.Mesh[] = [];
  private blimpLedMat!: THREE.MeshBasicMaterial;

  // 6. Parallax Layered Distant Skyline / Mountain Silhouettes
  private skylineClusters: SkylineCluster[] = [];
  private readonly liteMode: boolean;

  constructor(worldGroup: THREE.Group, stop: RouteStop, liteMode = false) {
    this.liteMode = liteMode;
    this.worldGroup = worldGroup;
    this.stop = stop;
    this.root = new THREE.Group();
    this.root.name = 'LivingWorld';
    this.worldGroup.add(this.root);

    const seed = hashString(`${stop.id}_living_world_v1`);
    this.rng = createRng(seed);
    this.skyTrainSide = seed % 2 === 0 ? -1 : 1;

    this.primaryCol = new THREE.Color(stop.theme.neonPrimary || '#00e5ff');
    this.secondaryCol = new THREE.Color(stop.theme.neonSecondary || '#ff2a85');
    this.festivalPalette = [
      this.primaryCol.clone(),
      this.secondaryCol.clone(),
      new THREE.Color('#00e5ff'),
      new THREE.Color('#ff1f8f'),
      new THREE.Color('#ffbe0b'),
      new THREE.Color('#39ff14'),
      new THREE.Color('#a855f7'),
      new THREE.Color('#ff6b1a'),
      new THREE.Color('#06f2b4'),
    ];

    this.buildGuardrailsAndFestoonLights();
    this.buildRoadsideBillboards();
    if (!this.liteMode) {
      this.buildCrowdGrandstandsAndSpectators();
      this.buildServiceHighwaysAndSkyTrain();
      this.buildSearchlightsAndBlimp();
    }
    this.buildParallaxSkyline();

    // Populate all InstancedMesh transforms immediately so frame 0 renders cleanly
    this.update(0, 0, 0, false);
  }

  // ==========================================================================
  // Resource Registration Helpers
  // ==========================================================================

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.push(tex);
    return tex;
  }

  // ==========================================================================
  // 1. Glowing Roadside Guardrails & Neon Festival String Lights (x = ±8.6)
  // ==========================================================================

  private buildGuardrailsAndFestoonLights(): void {
    const segCount = 14;
    const segLen = 24;
    this.guardrailSpan = segCount * segLen; // 336 units

    const railMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161c30,
        metalness: 0.86,
        roughness: 0.28,
      })
    );
    const postMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x222c45,
        metalness: 0.82,
        roughness: 0.34,
      })
    );
    const cableMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x1e293b,
      })
    );

    this.guardrailLedMatA = this.trackMat(
      new THREE.MeshBasicMaterial({ color: this.primaryCol.clone() })
    );
    this.guardrailLedMatB = this.trackMat(
      new THREE.MeshBasicMaterial({ color: this.secondaryCol.clone() })
    );

    const pennantMats = [
      this.trackMat(new THREE.MeshBasicMaterial({ color: this.primaryCol.clone(), side: THREE.DoubleSide })),
      this.trackMat(new THREE.MeshBasicMaterial({ color: this.secondaryCol.clone(), side: THREE.DoubleSide })),
      this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffbe0b'), side: THREE.DoubleSide })),
      this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#06f2b4'), side: THREE.DoubleSide })),
    ];

    const railBeamGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 0.34, segLen + 0.06));
    const railTopCapGeo = this.trackGeo(new THREE.BoxGeometry(0.3, 0.08, segLen + 0.06));
    const ledStripGeo = this.trackGeo(new THREE.BoxGeometry(0.06, 0.11, segLen - 0.3));
    const railPostGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 1.04, 0.16));
    const festoonPoleGeo = this.trackGeo(new THREE.CylinderGeometry(0.065, 0.095, 4.35, 6));
    const poleFinialGeo = this.trackGeo(new THREE.OctahedronGeometry(0.16, 0));

    // Catenary string light cable along 24-unit span
    const sagPts: THREE.Vector3[] = [];
    const sagSteps = 12;
    for (let k = 0; k <= sagSteps; k++) {
      const u = k / sagSteps;
      const z = -segLen * 0.5 + u * segLen;
      const sag = Math.sin(u * Math.PI) * 0.85;
      sagPts.push(new THREE.Vector3(0, 4.18 - sag, z));
    }
    const sagCurve = new THREE.CatmullRomCurve3(sagPts);
    const cableGeo = this.trackGeo(new THREE.TubeGeometry(sagCurve, 16, 0.024, 5, false));

    // Festive triangular pennant flag
    const pennantShape = new THREE.Shape();
    pennantShape.moveTo(0, 0);
    pennantShape.lineTo(0, -0.52);
    pennantShape.lineTo(0.34, -0.22);
    pennantShape.closePath();
    const pennantGeo = this.trackGeo(new THREE.ShapeGeometry(pennantShape));

    const bulbsPerSpan = 6;
    this.festoonBulbMeta = [];

    for (let i = 0; i < segCount; i++) {
      const segGroup = new THREE.Group();
      const z = -i * segLen + 30;
      segGroup.position.z = z;

      for (const side of [-1, 1] as const) {
        const railX = side * 8.6;
        const innerFaceX = side * 8.46;

        // Sleek dark-metallic W-beam guardrail + top cap
        const beam = new THREE.Mesh(railBeamGeo, railMetalMat);
        beam.position.set(railX, 0.72, 0);
        segGroup.add(beam);

        const cap = new THREE.Mesh(railTopCapGeo, postMetalMat);
        cap.position.set(railX, 0.93, 0);
        segGroup.add(cap);

        // Continuous glowing LED strip facing the track
        const ledMat = (i + (side > 0 ? 1 : 0)) % 2 === 0 ? this.guardrailLedMatA : this.guardrailLedMatB;
        const led = new THREE.Mesh(ledStripGeo, ledMat);
        led.position.set(innerFaceX, 0.74, 0);
        segGroup.add(led);

        // Support posts every 6 units
        for (let p = 0; p < 4; p++) {
          const pz = -segLen * 0.5 + 3 + p * 6;
          const post = new THREE.Mesh(railPostGeo, postMetalMat);
          post.position.set(railX + side * 0.06, 0.46, pz);
          segGroup.add(post);
        }

        // Tall festival string light pole at segment boundary
        const poleX = side * 8.78;
        const fPole = new THREE.Mesh(festoonPoleGeo, postMetalMat);
        fPole.position.set(poleX, 2.15, -segLen * 0.5);
        segGroup.add(fPole);

        const finial = new THREE.Mesh(poleFinialGeo, ledMat);
        finial.position.set(poleX, 4.38, -segLen * 0.5);
        segGroup.add(finial);

        // Catenary string wire
        const cable = new THREE.Mesh(cableGeo, cableMat);
        cable.position.set(poleX, 0, 0);
        segGroup.add(cable);

        // Hanging neon festival bulbs + alternating festive pennants along cable
        for (let b = 0; b < bulbsPerSpan; b++) {
          const u = (b + 0.5) / bulbsPerSpan;
          const bz = -segLen * 0.5 + u * segLen;
          const by = 4.18 - Math.sin(u * Math.PI) * 0.85 - 0.14;

          this.festoonBulbMeta.push({
            segIndex: i,
            side,
            localX: poleX,
            localY: by,
            localZ: bz,
            colorIndex: (i * bulbsPerSpan + b + (side > 0 ? 3 : 0)) % this.festivalPalette.length,
          });

          if (b % 2 === 0) {
            const pMesh = new THREE.Mesh(
              pennantGeo,
              pennantMats[(i + b + (side > 0 ? 1 : 0)) % pennantMats.length]
            );
            pMesh.position.set(poleX, by + 0.1, bz);
            pMesh.rotation.y = Math.PI * 0.5;
            segGroup.add(pMesh);
          }
        }
      }

      this.root.add(segGroup);
      this.guardrailSegments.push({ group: segGroup, z, index: i });
    }

    // Single InstancedMesh for ALL 168 glowing festival string bulbs!
    this.festoonBulbCount = this.festoonBulbMeta.length;
    const bulbGeo = this.trackGeo(new THREE.SphereGeometry(0.15, 8, 8));
    const bulbMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.festoonBulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, this.festoonBulbCount);
    this.festoonBulbInst.frustumCulled = false;
    for (let idx = 0; idx < this.festoonBulbCount; idx++) {
      const m = this.festoonBulbMeta[idx];
      this.festoonBulbInst.setColorAt(idx, this.festivalPalette[m.colorIndex]);
    }
    if (this.festoonBulbInst.instanceColor) {
      this.festoonBulbInst.instanceColor.needsUpdate = true;
    }
    this.root.add(this.festoonBulbInst);
  }

  // ==========================================================================
  // 2. Bustling Cheering Crowd Grandstands & 168 Animated Instanced Spectators
  // ==========================================================================

  private buildCrowdGrandstandsAndSpectators(): void {
    const pairs = 6; // 6 grandstands + 6 sidewalk decks per side = 24 modules total
    const stepSpacing = 56;
    this.crowdSpan = pairs * stepSpacing; // 336 units

    const deckDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x141a2e,
        metalness: 0.72,
        roughness: 0.36,
      })
    );
    const tierDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1d2540,
        metalness: 0.65,
        roughness: 0.4,
      })
    );
    const canopyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x11172a,
        metalness: 0.8,
        roughness: 0.28,
      })
    );
    const riserMatA = this.trackMat(new THREE.MeshBasicMaterial({ color: this.primaryCol.clone() }));
    const riserMatB = this.trackMat(new THREE.MeshBasicMaterial({ color: this.secondaryCol.clone() }));
    const goldAccentMat = this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffbe0b') }));

    // Shared geometries for grandstands & viewing decks
    const gsBaseGeo = this.trackGeo(new THREE.BoxGeometry(5.6, 0.42, 22));
    const gsTierGeo = this.trackGeo(new THREE.BoxGeometry(1.55, 0.88, 21.4));
    const gsRiserStripGeo = this.trackGeo(new THREE.BoxGeometry(0.08, 0.14, 21.5));
    const gsBackWallGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 5.2, 22));
    const gsRoofGeo = this.trackGeo(new THREE.BoxGeometry(5.8, 0.2, 22.4));
    const gsRoofTrimGeo = this.trackGeo(new THREE.BoxGeometry(0.16, 0.18, 22.5));
    const gsPillarGeo = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.14, 5.4, 6));

    const deckBaseGeo = this.trackGeo(new THREE.BoxGeometry(2.6, 0.32, 16));
    const deckTrimGeo = this.trackGeo(new THREE.BoxGeometry(0.1, 0.14, 16.04));
    const speakerBoxGeo = this.trackGeo(new THREE.BoxGeometry(1.0, 1.9, 1.0));
    const wooferRingGeo = this.trackGeo(new THREE.TorusGeometry(0.32, 0.045, 6, 14));

    this.crowdPlatforms = [];
    this.spectators = [];

    for (let i = 0; i < pairs; i++) {
      for (const side of [-1, 1] as const) {
        // ---- A. Stepped Neon Bleacher Grandstand ----
        const gsZ = -i * stepSpacing + (side === 1 ? -28 : 0) + 22;
        const gsGroup = new THREE.Group();
        gsGroup.position.set(side * 13.4, 0, gsZ);

        const base = new THREE.Mesh(gsBaseGeo, deckDarkMat);
        base.position.y = 0.21;
        gsGroup.add(base);

        // 3 stepped bleacher tiers rising outward away from the highway
        const tierLocalXs = [-1.65, 0.05, 1.75]; // multiplied by side so tier 0 is closest to road
        const tierHeights = [0.82, 1.72, 2.62];
        for (let t = 0; t < 3; t++) {
          const tx = side * tierLocalXs[t];
          const ty = tierHeights[t];

          const tierBlock = new THREE.Mesh(gsTierGeo, tierDarkMat);
          tierBlock.position.set(tx, ty - 0.42, 0);
          gsGroup.add(tierBlock);

          // Glowing neon step riser facing the highway
          const riser = new THREE.Mesh(gsRiserStripGeo, t % 2 === 0 ? riserMatA : riserMatB);
          riser.position.set(tx - side * 0.78, ty - 0.08, 0);
          gsGroup.add(riser);
        }

        // Back wall, canopy roof & glowing overhead neon marquee edge
        const backWall = new THREE.Mesh(gsBackWallGeo, canopyMat);
        backWall.position.set(side * 2.65, 2.8, 0);
        gsGroup.add(backWall);

        for (const pz of [-10.4, 0, 10.4]) {
          const pillar = new THREE.Mesh(gsPillarGeo, deckDarkMat);
          pillar.position.set(side * 2.45, 2.9, pz);
          gsGroup.add(pillar);
        }

        const roof = new THREE.Mesh(gsRoofGeo, canopyMat);
        roof.position.set(side * 0.2, 5.55, 0);
        roof.rotation.z = side * 0.1;
        gsGroup.add(roof);

        const roofTrim = new THREE.Mesh(gsRoofTrimGeo, (i + (side > 0 ? 1 : 0)) % 2 === 0 ? riserMatA : riserMatB);
        roofTrim.position.set(side * -2.65, 5.26, 0);
        gsGroup.add(roofTrim);

        // Top gold VIP crown strip
        const crownTrim = new THREE.Mesh(gsRoofTrimGeo, goldAccentMat);
        crownTrim.position.set(side * -2.65, 5.44, 0);
        gsGroup.add(crownTrim);

        this.root.add(gsGroup);
        const gsPlatformIdx = this.crowdPlatforms.length;
        this.crowdPlatforms.push({
          group: gsGroup,
          side,
          z: gsZ,
          kind: 'grandstand',
          wooferRings: [],
        });

        // Populate 10 animated cheering Pegman spectators across the 3 tiers! (12 grandstands * 10 = 120)
        const specsPerGrandstand = 10;
        for (let s = 0; s < specsPerGrandstand; s++) {
          const tier = s % 3;
          const slotZ = -9.2 + (s / (specsPerGrandstand - 1)) * 18.4 + (this.rng() - 0.5) * 1.1;
          const jitterX = (this.rng() - 0.5) * 0.42;
          const worldXOffset = side * 13.4 + side * tierLocalXs[tier] + jitterX;
          const baseY = tierHeights[tier] + 0.04;

          this.spectators.push({
            platformIndex: gsPlatformIdx,
            localX: worldXOffset,
            localY: baseY,
            localZ: slotZ,
            side,
            phase: this.rng() * Math.PI * 2,
            jumpSpeed: 5.5 + this.rng() * 3.8,
            jumpAmp: 0.22 + this.rng() * 0.26,
            waveSpeed: 6.2 + this.rng() * 4.5,
            scale: 0.9 + this.rng() * 0.26,
            baseStickColor: this.festivalPalette[Math.floor(this.rng() * this.festivalPalette.length)].clone(),
          });
        }

        // ---- B. Sidewalk Viewing Deck + Pulsing DJ Speaker Stack ----
        const deckZ = gsZ - 28;
        const deckGroup = new THREE.Group();
        deckGroup.position.set(side * 11.6, 0, deckZ);

        const deckBase = new THREE.Mesh(deckBaseGeo, deckDarkMat);
        deckBase.position.y = 0.16;
        deckGroup.add(deckBase);

        const deckTrim = new THREE.Mesh(deckTrimGeo, side < 0 ? riserMatB : riserMatA);
        deckTrim.position.set(-side * 1.28, 0.26, 0);
        deckGroup.add(deckTrim);

        // Twin street-party speaker stacks with pulsing neon woofer rings at ends of viewing deck
        const wooferRings: THREE.Mesh[] = [];
        for (const sz of [-6.8, 6.8]) {
          const spk = new THREE.Mesh(speakerBoxGeo, canopyMat);
          spk.position.set(side * 0.6, 1.25, sz);
          deckGroup.add(spk);

          for (const wy of [0.82, 1.56]) {
            const ring = new THREE.Mesh(wooferRingGeo, wy > 1.0 ? riserMatA : riserMatB);
            ring.rotation.y = Math.PI * 0.5;
            ring.position.set(side * 0.08, wy, sz);
            deckGroup.add(ring);
            wooferRings.push(ring);
          }
        }

        this.root.add(deckGroup);
        const deckPlatformIdx = this.crowdPlatforms.length;
        this.crowdPlatforms.push({
          group: deckGroup,
          side,
          z: deckZ,
          kind: 'deck',
          wooferRings,
        });

        // Populate 4 lively sidewalk spectators per viewing deck (12 decks * 4 = 48 -> 168 total spectators!)
        for (let s = 0; s < 4; s++) {
          const slotZ = -4.6 + s * 3.05 + (this.rng() - 0.5) * 0.7;
          const worldXOffset = side * (11.15 + this.rng() * 0.9);
          this.spectators.push({
            platformIndex: deckPlatformIdx,
            localX: worldXOffset,
            localY: 0.34,
            localZ: slotZ,
            side,
            phase: this.rng() * Math.PI * 2,
            jumpSpeed: 6.2 + this.rng() * 3.8,
            jumpAmp: 0.28 + this.rng() * 0.28,
            waveSpeed: 7.0 + this.rng() * 4.5,
            scale: 0.92 + this.rng() * 0.24,
            baseStickColor: this.festivalPalette[Math.floor(this.rng() * this.festivalPalette.length)].clone(),
          });
        }
      }
    }

    // ---- InstancedMesh #1, #2, #3: 168 Animated Cheering Pegman Spectators ----
    const totalSpecs = this.spectators.length; // 168 spectators!

    // Stylized Pegman torso+legs silhouette (tapered capsule/cylinder)
    const bodyGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 1.05, 8));
    bodyGeo.translate(0, 0.525, 0);
    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.38,
        metalness: 0.18,
        emissive: new THREE.Color('#20183a'),
        emissiveIntensity: 0.35,
      })
    );
    this.specBodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, totalSpecs);
    this.specBodyInst.frustumCulled = false;

    // Iconic Pegman sphere head
    const headGeo = this.trackGeo(new THREE.SphereGeometry(0.27, 10, 8));
    const headMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.32,
        metalness: 0.15,
        emissive: new THREE.Color('#261d40'),
        emissiveIntensity: 0.4,
      })
    );
    this.specHeadInst = new THREE.InstancedMesh(headGeo, headMat, totalSpecs);
    this.specHeadInst.frustumCulled = false;

    // Glowing neon glowstick / foam finger baton waved overhead!
    const stickGeo = this.trackGeo(new THREE.CylinderGeometry(0.065, 0.045, 0.85, 6));
    stickGeo.translate(0, 0.425, 0);
    const stickMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.specStickInst = new THREE.InstancedMesh(stickGeo, stickMat, totalSpecs);
    this.specStickInst.frustumCulled = false;

    // Assign vibrant festival colors per spectator
    const bodyColors = [
      '#ff2a85',
      '#00e5ff',
      '#ffb703',
      '#39ff14',
      '#c084fc',
      '#fb7185',
      '#38bdf8',
      '#f97316',
      '#2dd4bf',
      '#facc15',
    ];
    const headColors = [
      '#ffd166',
      '#ff9f1c',
      '#72efdd',
      '#ff70a6',
      '#a5f3fc',
      '#fde047',
    ];

    for (let i = 0; i < totalSpecs; i++) {
      const bCol = new THREE.Color(bodyColors[Math.floor(this.rng() * bodyColors.length)]);
      const hCol = new THREE.Color(headColors[Math.floor(this.rng() * headColors.length)]);
      this.specBodyInst.setColorAt(i, bCol);
      this.specHeadInst.setColorAt(i, hCol);
      this.specStickInst.setColorAt(i, this.spectators[i].baseStickColor);
    }
    if (this.specBodyInst.instanceColor) this.specBodyInst.instanceColor.needsUpdate = true;
    if (this.specHeadInst.instanceColor) this.specHeadInst.instanceColor.needsUpdate = true;
    if (this.specStickInst.instanceColor) this.specStickInst.instanceColor.needsUpdate = true;

    this.root.add(this.specBodyInst);
    this.root.add(this.specHeadInst);
    this.root.add(this.specStickInst);

    // ---- InstancedMesh #4: Sparkling Camera Strobe Pops Across the Crowd ----
    const flashCount = 24;
    const flashGeo = this.trackGeo(new THREE.OctahedronGeometry(0.38, 0));
    const flashMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.flashInst = new THREE.InstancedMesh(flashGeo, flashMat, flashCount);
    this.flashInst.frustumCulled = false;

    const flashColors = [
      new THREE.Color('#fff3b0'),
      new THREE.Color('#a5f3fc'),
      new THREE.Color('#fbcfe8'),
      new THREE.Color('#fef08a'),
    ];
    this.flashes = [];
    for (let i = 0; i < flashCount; i++) {
      this.flashInst.setColorAt(i, flashColors[i % flashColors.length]);
      this.flashes.push({
        spectatorIndex: Math.floor(this.rng() * totalSpecs),
        timer: 0,
        duration: 0.11 + this.rng() * 0.08,
        cooldown: this.rng() * 1.4,
      });
    }
    if (this.flashInst.instanceColor) this.flashInst.instanceColor.needsUpdate = true;
    this.root.add(this.flashInst);
  }

  // ==========================================================================
  // 3. Vibrant Animated Roadside Neon Billboards & Regional Signs (x = ±13..±19)
  // ==========================================================================

  private getBillboardSpecs(): BillboardSpec[] {
    const cityUpper = this.stop.city.toUpperCase();
    const highwayUpper = this.stop.highway.toUpperCase();
    const pHex = this.stop.theme.neonPrimary || '#00e5ff';
    const sHex = this.stop.theme.neonSecondary || '#ff2a85';

    const regionalSpec: BillboardSpec =
      this.stop.country === 'MEXICO'
        ? {
            id: 'tacos_nitro',
            headline: 'TACOS & NITRO',
            subline: `FIESTA TURBO • ${this.stop.name.toUpperCase()}`,
            badge: 'MÉXICO LIVE',
            primary: '#ff6b1a',
            secondary: '#39ff14',
            motif: 'fiesta',
          }
        : {
            id: 'usa_coast_tour',
            headline: 'USA COAST TOUR',
            subline: `50-STATE NEON GRAND PRIX • ${this.stop.code}`,
            badge: 'OFFICIAL ROUTE',
            primary: '#00e5ff',
            secondary: '#ff2a85',
            motif: 'usa',
          };

    return [
      {
        id: `city_live_${this.stop.id}`,
        headline: `${cityUpper} LIVE!`,
        subline: `STACKMAN CIRCUIT • ${this.stop.code}`,
        badge: 'TONIGHT',
        primary: pHex,
        secondary: sHex,
        motif: 'equalizer',
      },
      {
        id: `hwy_turbo_${this.stop.id}`,
        headline: `${highwayUpper} TURBO LANE`,
        subline: 'HIGH-SPEED SIGN SURFING ZONE',
        badge: 'EXPRESS',
        primary: '#00e5ff',
        secondary: '#ffbe0b',
        motif: 'chevrons',
      },
      {
        id: 'neon_diner_24h',
        headline: 'NEON DINER • OPEN 24H',
        subline: 'MIDNIGHT FUEL • SHAKES • BOOST',
        badge: 'EXIT AHEAD',
        primary: '#ff1f8f',
        secondary: '#06f2b4',
        motif: 'diner',
      },
      {
        id: `expo_${this.stop.id}`,
        headline: 'STACKMAN EXPO',
        subline: `LIVE STUNT FESTIVAL • ${this.stop.region.toUpperCase()}`,
        badge: 'ALL ACCESS',
        primary: '#a855f7',
        secondary: '#ffbe0b',
        motif: 'starburst',
      },
      regionalSpec,
      {
        id: `arena_${this.stop.id}`,
        headline: 'SIGN-SURF ARENA',
        subline: this.stop.snatchZoneName.toUpperCase(),
        badge: 'SNATCH ZONE',
        primary: sHex,
        secondary: '#ffbe0b',
        motif: 'surf',
      },
    ];
  }

  private createBillboardTexture(spec: BillboardSpec): THREE.CanvasTexture {
    const cached = this.billboardTexCache.get(spec.id);
    if (cached) return cached;

    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Deep midnight cyber backdrop (prevents bloom washout!)
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#070a18');
    grad.addColorStop(0.55, '#111632');
    grad.addColorStop(1, '#090c1c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle synthwave perspective grid lines
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.13)';
    ctx.lineWidth = 1.5;
    for (let y = 24; y < h; y += 24) {
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(w - 12, y);
      ctx.stroke();
    }
    for (let x = 32; x < w; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, h - 12);
      ctx.stroke();
    }

    // Outer double neon frame border
    ctx.save();
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = spec.primary;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.shadowColor = spec.secondary;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = spec.secondary;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.restore();

    // Decorative theme motif in background corners
    ctx.save();
    if (spec.motif === 'equalizer') {
      for (let i = 0; i < 14; i++) {
        const bh = 18 + ((i * 23) % 44);
        ctx.fillStyle = i % 2 === 0 ? spec.primary : spec.secondary;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(32 + i * 32, h - 28 - bh, 18, bh);
      }
    } else if (spec.motif === 'chevrons') {
      ctx.strokeStyle = spec.secondary;
      ctx.lineWidth = 6;
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 4; i++) {
        const cx = 54 + i * 26;
        ctx.beginPath();
        ctx.moveTo(cx, 54);
        ctx.lineTo(cx + 20, 86);
        ctx.lineTo(cx, 118);
        ctx.stroke();
      }
    } else if (spec.motif === 'diner') {
      // Glowing neon cup + steam lines on right edge
      ctx.strokeStyle = spec.secondary;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.45;
      ctx.strokeRect(w - 86, 62, 42, 36);
      ctx.beginPath();
      ctx.arc(w - 44, 80, 11, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();
    } else if (spec.motif === 'fiesta') {
      // Festive stepped diamond border accents
      ctx.fillStyle = spec.secondary;
      ctx.globalAlpha = 0.4;
      for (let x = 44; x < w - 40; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 30);
        ctx.lineTo(x + 12, 42);
        ctx.lineTo(x, 54);
        ctx.lineTo(x - 12, 42);
        ctx.closePath();
        ctx.fill();
      }
    } else if (spec.motif === 'usa' || spec.motif === 'starburst') {
      ctx.fillStyle = spec.secondary;
      ctx.globalAlpha = 0.38;
      for (const sx of [56, w - 56]) {
        ctx.beginPath();
        for (let p = 0; p < 10; p++) {
          const r = p % 2 === 0 ? 22 : 9;
          const a = (p * Math.PI) / 5 - Math.PI / 2;
          const px = sx + Math.cos(a) * r;
          const py = 74 + Math.sin(a) * r;
          if (p === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Surfboard silhouette outline
      ctx.strokeStyle = spec.primary;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.52, 190, 56, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Top pill badge
    ctx.save();
    const badgeW = 196;
    const badgeH = 30;
    const badgeX = (w - badgeW) * 0.5;
    const badgeY = 30;
    ctx.fillStyle = spec.secondary;
    ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    ctx.fillStyle = '#070a18';
    ctx.font = '900 17px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.badge, w * 0.5, badgeY + badgeH * 0.5 + 1);
    ctx.restore();

    // Bold saturated neon headline (fit cleanly inside width)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let fontSize = 50;
    ctx.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
    while (ctx.measureText(spec.headline).width > w - 68 && fontSize > 26) {
      fontSize -= 2;
      ctx.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
    }
    ctx.shadowColor = spec.primary;
    ctx.shadowBlur = 14;
    ctx.fillStyle = spec.primary;
    ctx.fillText(spec.headline, w * 0.5, 128);

    // Crisp tinted inner stroke (never pure harsh white slab)
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e0f2fe';
    ctx.globalAlpha = 0.82;
    ctx.fillText(spec.headline, w * 0.5, 127);
    ctx.restore();

    // Glowing divider bar
    ctx.fillStyle = spec.secondary;
    ctx.fillRect(58, 170, w - 116, 4);

    // Subline ticker
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let subSize = 21;
    ctx.font = `800 ${subSize}px "Trebuchet MS", Arial, sans-serif`;
    while (ctx.measureText(spec.subline).width > w - 64 && subSize > 13) {
      subSize -= 1;
      ctx.font = `800 ${subSize}px "Trebuchet MS", Arial, sans-serif`;
    }
    ctx.fillStyle = spec.secondary;
    ctx.fillText(spec.subline, w * 0.5, 204);
    ctx.restore();

    const tex = this.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.billboardTexCache.set(spec.id, tex);
    return tex;
  }

  private buildRoadsideBillboards(): void {
    const specs = this.getBillboardSpecs();
    const countPerSide = 5;
    const spacing = 68;
    this.billboardSpan = countPerSide * spacing; // 340 units

    const steelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e263c,
        metalness: 0.85,
        roughness: 0.3,
      })
    );
    const housingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0c1020,
        metalness: 0.75,
        roughness: 0.35,
      })
    );

    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.32, 10.8, 8));
    const crossBraceGeo = this.trackGeo(new THREE.BoxGeometry(4.4, 0.16, 0.16));
    const catwalkGeo = this.trackGeo(new THREE.BoxGeometry(9.8, 0.16, 1.05));
    const boardGeo = this.trackGeo(new THREE.BoxGeometry(9.6, 4.8, 0.44));
    const frameHGeo = this.trackGeo(new THREE.BoxGeometry(9.88, 0.2, 0.56));
    const frameVGeo = this.trackGeo(new THREE.BoxGeometry(0.2, 5.08, 0.56));
    const pulseBarGeo = this.trackGeo(new THREE.BoxGeometry(7.8, 0.22, 0.26));
    const beaconGeo = this.trackGeo(new THREE.SphereGeometry(0.24, 8, 8));

    this.billboards = [];
    let specCursor = 0;

    for (let i = 0; i < countPerSide; i++) {
      for (const side of [-1, 1] as const) {
        const spec = specs[specCursor % specs.length];
        specCursor++;

        const group = new THREE.Group();
        const z = -i * spacing + (side === 1 ? -34 : 0) + 12;
        const x = side * (20.2 + (i % 2) * 1.2);
        group.position.set(x, 0, z);
        // Angle slightly inward toward the highway center so player reads effortlessly!
        group.rotation.y = -side * 0.22;

        // Twin steel truss columns + diagonal bracing
        for (const px of [-2.4, 2.4]) {
          const pole = new THREE.Mesh(poleGeo, steelMat);
          pole.position.set(px, 5.4, -0.15);
          group.add(pole);
        }
        for (const by of [2.8, 6.2]) {
          const brace = new THREE.Mesh(crossBraceGeo, steelMat);
          brace.position.set(0, by, -0.15);
          brace.rotation.z = by > 4.0 ? 0.32 : -0.32;
          group.add(brace);
        }

        // Service catwalk beneath billboard
        const catwalk = new THREE.Mesh(catwalkGeo, steelMat);
        catwalk.position.set(0, 8.35, 0.35);
        group.add(catwalk);

        // Billboard sign board with procedural neon Canvas2D texture facing +Z
        const tex = this.createBillboardTexture(spec);
        const faceMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            map: tex,
            color: new THREE.Color('#dbeafe'), // keeps peak luma safely under bloom washout
          })
        );
        const board = new THREE.Mesh(boardGeo, [
          housingMat,
          housingMat,
          housingMat,
          housingMat,
          faceMat, // +Z facing approaching racer
          housingMat,
        ]);
        board.position.set(0, 11.05, 0);
        group.add(board);

        // Glowing neon frame rails + animated pulsing accent bars
        const cPrimary = new THREE.Color(spec.primary);
        const cSecondary = new THREE.Color(spec.secondary);
        const frameMat = this.trackMat(new THREE.MeshBasicMaterial({ color: cPrimary.clone() }));
        const pulseMat = this.trackMat(new THREE.MeshBasicMaterial({ color: cSecondary.clone() }));

        const topFrame = new THREE.Mesh(frameHGeo, frameMat);
        topFrame.position.set(0, 13.55, 0);
        group.add(topFrame);

        const botFrame = new THREE.Mesh(frameHGeo, frameMat);
        botFrame.position.set(0, 8.55, 0);
        group.add(botFrame);

        for (const fx of [-4.86, 4.86]) {
          const vFrame = new THREE.Mesh(frameVGeo, frameMat);
          vFrame.position.set(fx, 11.05, 0);
          group.add(vFrame);
        }

        // Animated top & bottom pulsing accent bars + corner beacons
        const topPulse = new THREE.Mesh(pulseBarGeo, pulseMat);
        topPulse.position.set(0, 13.92, 0.14);
        group.add(topPulse);

        const botPulse = new THREE.Mesh(pulseBarGeo, pulseMat);
        botPulse.position.set(0, 8.18, 0.3);
        group.add(botPulse);

        for (const bx of [-4.86, 4.86]) {
          const beacon = new THREE.Mesh(beaconGeo, pulseMat);
          beacon.position.set(bx, 13.75, 0.15);
          group.add(beacon);
        }

        this.root.add(group);
        this.billboards.push({
          group,
          z,
          side,
          phase: this.rng() * Math.PI * 2,
          accentMats: [frameMat, pulseMat],
          baseColors: [cPrimary, cSecondary],
        });
      }
    }
  }

  // ==========================================================================
  // 4. Parallel Neon Service Highways, 12 Synthwave Cars & Elevated Sky-Train
  // ==========================================================================

  private createServiceRoadTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#0c1021';
    ctx.fillRect(0, 0, 256, 512);

    // Subtle asphalt lane sheen
    ctx.fillStyle = '#121830';
    ctx.fillRect(20, 0, 216, 512);

    // Glowing neon curb borders
    ctx.fillStyle = this.stop.theme.neonPrimary || '#00e5ff';
    ctx.fillRect(4, 0, 10, 512);
    ctx.fillStyle = this.stop.theme.neonSecondary || '#ff2a85';
    ctx.fillRect(242, 0, 10, 512);

    // Dashed glowing center divider between forward & oncoming lanes
    ctx.fillStyle = '#ffbe0b';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(124, y, 8, 34);
    }

    const tex = this.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 24);
    return tex;
  }

  private buildServiceHighwaysAndSkyTrain(): void {
    // ---- A. Parallel Service Highway Ribbons at x = ±23.5 ----
    this.serviceRoadTex = this.createServiceRoadTexture();
    const sRoadGeo = this.trackGeo(new THREE.PlaneGeometry(7.2, 480));
    sRoadGeo.rotateX(-Math.PI / 2);
    const sRoadMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.serviceRoadTex,
      })
    );

    this.serviceRoadLeft = new THREE.Mesh(sRoadGeo, sRoadMat);
    this.serviceRoadLeft.position.set(-23.5, 0.01, -160);
    this.root.add(this.serviceRoadLeft);

    this.serviceRoadRight = new THREE.Mesh(sRoadGeo, sRoadMat);
    this.serviceRoadRight.position.set(23.5, 0.01, -160);
    this.root.add(this.serviceRoadRight);

    // ---- B. 12 Stylized Neon Synthwave Cars / Hover-Cruisers ----
    const chassisGeo = this.trackGeo(new THREE.BoxGeometry(1.95, 0.56, 4.4));
    const cabinGeo = this.trackGeo(new THREE.BoxGeometry(1.52, 0.44, 2.05));
    const spoilerGeo = this.trackGeo(new THREE.BoxGeometry(1.95, 0.1, 0.36));
    const underglowGeo = this.trackGeo(new THREE.BoxGeometry(2.04, 0.07, 4.1));
    const lightBarGeo = this.trackGeo(new THREE.BoxGeometry(0.54, 0.16, 0.1));
    const streakGeo = this.trackGeo(new THREE.PlaneGeometry(0.42, 7.5));
    streakGeo.rotateX(-Math.PI / 2);

    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b132b,
        emissive: new THREE.Color('#0ea5e9'),
        emissiveIntensity: 0.25,
        metalness: 0.92,
        roughness: 0.12,
      })
    );
    const tailMat = this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1e56') }));
    const tailStreakMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ff1e8a'),
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const headMatCyan = this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#00f0ff') }));
    const headMatGold = this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd166') }));
    const headStreakMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#38f9ff'),
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );

    const carPaintColors = [0x1c1f3b, 0x2b163d, 0x0f2a3d, 0x36172d, 0x152238, 0x2a1e42];
    const carPaintMats = carPaintColors.map((hex) =>
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          metalness: 0.85,
          roughness: 0.22,
        })
      )
    );

    this.trafficCars = [];
    for (let i = 0; i < 12; i++) {
      const side: -1 | 1 = i < 6 ? -1 : 1;
      const localIdx = i % 6;
      const isForward = localIdx < 3; // 6 forward (-Z), 6 oncoming (+Z)
      const laneX = side * (isForward ? 21.8 : 25.2);
      const z = -((localIdx % 3) * 115 + (isForward ? 20 : 65) + (side > 0 ? 40 : 0)) + 20;
      // Forward cars cruise along -Z so player zooms past or races alongside; oncoming cars rush +Z!
      const velZ = isForward ? -(18 + (i % 3) * 7) : 28 + (i % 3) * 8;

      const car = new THREE.Group();
      car.position.set(laneX, 0.36, z);
      // Forward cars face -Z; oncoming cars face +Z (rotated PI)
      if (!isForward) {
        car.rotation.y = Math.PI;
      }

      const bodyMat = carPaintMats[i % carPaintMats.length];
      const chassis = new THREE.Mesh(chassisGeo, bodyMat);
      chassis.position.y = 0.24;
      car.add(chassis);

      const cabin = new THREE.Mesh(cabinGeo, glassMat);
      cabin.position.set(0, 0.66, 0.25);
      car.add(cabin);

      const spoiler = new THREE.Mesh(spoilerGeo, bodyMat);
      spoiler.position.set(0, 0.68, 1.98);
      car.add(spoiler);

      const glowColor = isForward
        ? this.festivalPalette[(i + 1) % this.festivalPalette.length]
        : new THREE.Color('#00e5ff');
      const underglowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: glowColor.clone() }));
      const underglow = new THREE.Mesh(underglowGeo, underglowMat);
      underglow.position.y = -0.02;
      car.add(underglow);

      // Rear twin bright red/magenta taillights (+Z in car local space)
      for (const lx of [-0.62, 0.62]) {
        const tl = new THREE.Mesh(lightBarGeo, tailMat);
        tl.position.set(lx, 0.32, 2.22);
        car.add(tl);

        if (isForward) {
          // Glowing trailing light streak behind forward-moving synthwave cars!
          const streak = new THREE.Mesh(streakGeo, tailStreakMat);
          streak.position.set(lx, 0.24, 6.0);
          car.add(streak);
        }
      }

      // Front twin cyan/gold headlights (-Z in car local space)
      const hMat = i % 2 === 0 ? headMatCyan : headMatGold;
      for (const lx of [-0.62, 0.62]) {
        const hl = new THREE.Mesh(lightBarGeo, hMat);
        hl.position.set(lx, 0.28, -2.22);
        car.add(hl);

        if (!isForward) {
          // Volumetric headlight beams streaking ahead of oncoming traffic!
          const beam = new THREE.Mesh(streakGeo, headStreakMat);
          beam.position.set(lx, 0.14, -6.0);
          car.add(beam);
        }
      }

      this.root.add(car);
      this.trafficCars.push({
        group: car,
        side,
        laneX,
        z,
        velZ,
        bobPhase: this.rng() * Math.PI * 2,
        underglowMat,
      });
    }

    // ---- C. Elevated Glowing Neon Monorail Track & 5-Car Sky-Train ----
    const trackX = this.skyTrainSide * 35.5;
    const trackY = 15.2;

    const trackSteelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x171f36,
        metalness: 0.85,
        roughness: 0.28,
      })
    );
    const trackGlowA = this.trackMat(new THREE.MeshBasicMaterial({ color: this.primaryCol.clone() }));
    const trackGlowB = this.trackMat(new THREE.MeshBasicMaterial({ color: this.secondaryCol.clone() }));

    this.monorailTrack = new THREE.Group();
    this.monorailTrack.position.set(trackX, trackY, -160);

    const beamMesh = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.1, 1.05, 480)), trackSteelMat);
    this.monorailTrack.add(beamMesh);

    for (const s of [-1, 1]) {
      const sideRail = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.16, 0.22, 480)), s < 0 ? trackGlowA : trackGlowB);
      sideRail.position.set(s * 1.12, 0.15, 0);
      this.monorailTrack.add(sideRail);
    }
    this.root.add(this.monorailTrack);

    // Recycled futuristic monorail support pylons
    const pylonCount = 10;
    const pylonSpacing = 40;
    this.monorailPylonSpan = pylonCount * pylonSpacing;
    const pylonStemGeo = this.trackGeo(new THREE.BoxGeometry(1.1, trackY - 0.5, 1.4));
    const pylonCapGeo = this.trackGeo(new THREE.BoxGeometry(3.2, 0.75, 1.8));
    const pylonRibGeo = this.trackGeo(new THREE.BoxGeometry(0.18, trackY - 1.2, 0.22));

    this.monorailPylons = [];
    for (let i = 0; i < pylonCount; i++) {
      const pGroup = new THREE.Group();
      const pz = -i * pylonSpacing + 30;
      pGroup.position.set(trackX, 0, pz);

      const stem = new THREE.Mesh(pylonStemGeo, trackSteelMat);
      stem.position.y = (trackY - 0.5) * 0.5;
      pGroup.add(stem);

      const cap = new THREE.Mesh(pylonCapGeo, trackSteelMat);
      cap.position.y = trackY - 0.75;
      pGroup.add(cap);

      const rib = new THREE.Mesh(pylonRibGeo, i % 2 === 0 ? trackGlowA : trackGlowB);
      rib.position.set(-this.skyTrainSide * 0.62, (trackY - 1.2) * 0.5, 0);
      pGroup.add(rib);

      this.root.add(pGroup);
      this.monorailPylons.push({ group: pGroup, z: pz });
    }

    // Sleek 5-car Futuristic Neon Sky-Train gliding at y = 14.9!
    this.skyTrainGroup = new THREE.Group();
    this.skyTrainZ = -180;
    this.skyTrainGroup.position.set(trackX, trackY + 1.45, this.skyTrainZ);

    const trainHullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e2948,
        metalness: 0.88,
        roughness: 0.2,
      })
    );
    const windowGlowMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd966') })
    );
    const trainStripeMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#00e5ff') })
    );
    const couplerMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1f8f') })
    );

    const carLen = 11.2;
    const carGap = 0.85;
    const carGeo = this.trackGeo(new THREE.BoxGeometry(2.5, 2.2, carLen));
    const windowStripGeo = this.trackGeo(new THREE.BoxGeometry(2.58, 0.68, 1.35));
    const stripeGeo = this.trackGeo(new THREE.BoxGeometry(2.6, 0.16, carLen - 0.3));
    const couplerGeo = this.trackGeo(new THREE.BoxGeometry(1.8, 1.6, carGap + 0.2));
    const noseConeGeo = this.trackGeo(new THREE.ConeGeometry(1.55, 3.6, 4));
    noseConeGeo.rotateY(Math.PI / 4);
    noseConeGeo.rotateX(-Math.PI / 2);

    const numCars = 5;
    for (let c = 0; c < numCars; c++) {
      const cz = (c - (numCars - 1) * 0.5) * (carLen + carGap);
      const carMesh = new THREE.Mesh(carGeo, trainHullMat);
      carMesh.position.z = cz;
      this.skyTrainGroup.add(carMesh);

      // Luminous neon racing stripe along both flanks
      const stripe = new THREE.Mesh(stripeGeo, trainStripeMat);
      stripe.position.set(0, -0.52, cz);
      this.skyTrainGroup.add(stripe);

      // Illuminated passenger windows (6 warm glowing bays per car!)
      for (let wIdx = 0; wIdx < 6; wIdx++) {
        const wz = cz - carLen * 0.5 + 1.2 + wIdx * 1.76;
        const win = new THREE.Mesh(windowStripGeo, windowGlowMat);
        win.position.set(0, 0.25, wz);
        this.skyTrainGroup.add(win);
      }

      // Glowing accordion coupler between cars
      if (c < numCars - 1) {
        const coupler = new THREE.Mesh(couplerGeo, couplerMat);
        coupler.position.z = cz + (carLen + carGap) * 0.5;
        this.skyTrainGroup.add(coupler);
      }
    }

    // Streamlined aerodynamic front (-Z) & rear (+Z) nose cones + lights
    const frontZ = -((numCars - 1) * 0.5) * (carLen + carGap) - carLen * 0.5;
    const frontNose = new THREE.Mesh(noseConeGeo, trainHullMat);
    frontNose.position.set(0, -0.1, frontZ - 1.65);
    this.skyTrainGroup.add(frontNose);

    const headLamp = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.6, 0.36, 0.25)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#00f0ff') }))
    );
    headLamp.position.set(0, -0.25, frontZ - 2.6);
    this.skyTrainGroup.add(headLamp);

    const rearZ = ((numCars - 1) * 0.5) * (carLen + carGap) + carLen * 0.5;
    const rearNose = new THREE.Mesh(noseConeGeo, trainHullMat);
    rearNose.rotation.y = Math.PI;
    rearNose.position.set(0, -0.1, rearZ + 1.65);
    this.skyTrainGroup.add(rearNose);

    const tailLamp = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.6, 0.36, 0.25)),
      tailMat
    );
    tailLamp.position.set(0, -0.25, rearZ + 2.6);
    this.skyTrainGroup.add(tailLamp);

    this.root.add(this.skyTrainGroup);
  }

  // ==========================================================================
  // 5. 8 Sweeping Concert Sky Laser Beams & Floating Neon Tour Blimp
  // ==========================================================================

  private createBeamFadeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    // Smooth vertical gradient: bright near projector emitter (bottom), silky transparent fade to sky tip (top)
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.32)');
    grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.78)');
    grad.addColorStop(0.95, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.45)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);

    const tex = this.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createBlimpLedTexture(): THREE.CanvasTexture {
    const w = 1024;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    // Dark LED matrix screen panel
    ctx.fillStyle = '#060916';
    ctx.fillRect(0, 0, w, h);

    // Subtle LED pixel matrix scanlines
    ctx.fillStyle = 'rgba(0, 229, 255, 0.07)';
    for (let y = 0; y < h; y += 8) {
      ctx.fillRect(0, y, w, 2);
    }

    const pHex = this.stop.theme.neonPrimary || '#00e5ff';
    const sHex = this.stop.theme.neonSecondary || '#ff2a85';

    // Crisp illuminated neon border rails
    ctx.fillStyle = pHex;
    ctx.fillRect(14, 14, w - 28, 8);
    ctx.fillRect(14, h - 22, w - 28, 8);
    ctx.fillStyle = sHex;
    ctx.fillRect(14, 28, w - 28, 4);
    ctx.fillRect(14, h - 32, w - 28, 4);

    // Main LED banner text: "STACKMAN WORLD TOUR • ${stop.code}"
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 66px Impact, "Arial Black", sans-serif';
    ctx.shadowColor = pHex;
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffbe0b';
    ctx.fillText(`STACKMAN WORLD TOUR  •  ${this.stop.code}`, w * 0.5, h * 0.44);

    ctx.shadowColor = sHex;
    ctx.shadowBlur = 10;
    ctx.font = '800 32px "Trebuchet MS", Arial, sans-serif';
    ctx.fillStyle = pHex;
    ctx.fillText(
      `★  ${this.stop.city.toUpperCase()}  •  ${this.stop.highway.toUpperCase()} LIVE  ★`,
      w * 0.5,
      h * 0.74
    );
    ctx.restore();

    const tex = this.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private buildSearchlightsAndBlimp(): void {
    // ---- A. 8 Sweeping Concert Sky Searchlights ----
    const countPerSide = 4;
    const spacing = 85;
    this.searchlightSpan = countPerSide * spacing; // 340 units

    const fadeTex = this.createBeamFadeTexture();
    const baseMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x192035,
        metalness: 0.85,
        roughness: 0.3,
      })
    );
    const projectorGeo = this.trackGeo(new THREE.CylinderGeometry(0.65, 0.95, 1.35, 10));
    const emitterGeo = this.trackGeo(new THREE.TorusGeometry(0.62, 0.1, 6, 14));
    emitterGeo.rotateX(Math.PI / 2);

    // Tapered upward light cone (pivot at emitter base y = 0)
    const coneGeo = this.trackGeo(new THREE.CylinderGeometry(5.6, 0.42, 96, 14, 1, true));
    coneGeo.translate(0, 48, 0);

    const beamColors = [
      this.primaryCol,
      this.secondaryCol,
      new THREE.Color('#00e5ff'),
      new THREE.Color('#ff1f8f'),
      new THREE.Color('#ffbe0b'),
      new THREE.Color('#a855f7'),
      new THREE.Color('#06f2b4'),
      new THREE.Color('#ff6b1a'),
    ];

    this.searchlights = [];
    let beamIdx = 0;

    for (let i = 0; i < countPerSide; i++) {
      for (const side of [-1, 1] as const) {
        const bCol = beamColors[beamIdx % beamColors.length];
        const baseOpacity = 0.115 + (beamIdx % 3) * 0.014; // strictly 0.115..0.143 (silky, zero washout!)
        beamIdx++;

        const baseGroup = new THREE.Group();
        const z = -i * spacing + (side === 1 ? -42 : 0) + 18;
        const x = side * (i % 2 === 0 ? 19.2 : 28.4);
        baseGroup.position.set(x, 0, z);

        const housing = new THREE.Mesh(projectorGeo, baseMetalMat);
        housing.position.y = 0.68;
        baseGroup.add(housing);

        const emitterMat = this.trackMat(new THREE.MeshBasicMaterial({ color: bCol.clone() }));
        const emitter = new THREE.Mesh(emitterGeo, emitterMat);
        emitter.position.y = 1.36;
        baseGroup.add(emitter);

        const pivot = new THREE.Group();
        pivot.position.y = 1.32;
        baseGroup.add(pivot);

        const coneMat = this.trackMat(
          new THREE.MeshBasicMaterial({
            color: bCol.clone(),
            alphaMap: fadeTex,
            transparent: true,
            opacity: baseOpacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        const cone = new THREE.Mesh(coneGeo, coneMat);
        pivot.add(cone);

        this.root.add(baseGroup);
        this.searchlights.push({
          pivot,
          baseGroup,
          z,
          side,
          phase: this.rng() * Math.PI * 2,
          speedX: 0.45 + this.rng() * 0.35,
          speedZ: 0.32 + this.rng() * 0.32,
          coneMat,
          baseOpacity,
        });
      }
    }

    // ---- B. Floating Neon Tour Blimp (y = 44, upper sky ahead of player) ----
    this.blimpGroup = new THREE.Group();
    this.blimpGroup.position.set(0, 44, -155);

    const hullMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161d3a,
        emissive: this.primaryCol.clone(),
        emissiveIntensity: 0.14,
        metalness: 0.72,
        roughness: 0.3,
      })
    );
    const finMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c2548,
        metalness: 0.78,
        roughness: 0.28,
      })
    );
    const neonRibMat = this.trackMat(new THREE.MeshBasicMaterial({ color: this.primaryCol.clone() }));
    const finTrimMat = this.trackMat(new THREE.MeshBasicMaterial({ color: this.secondaryCol.clone() }));

    // Sculpted elongated airship hull (oriented along X so its giant LED billboard faces +Z toward the player!)
    const hullGeo = this.trackGeo(new THREE.SphereGeometry(5.6, 22, 16));
    hullGeo.scale(2.65, 1.0, 1.05);
    const hull = new THREE.Mesh(hullGeo, hullMat);
    this.blimpGroup.add(hull);

    // Glowing neon equatorial belt & nose cone tip
    const beltGeo = this.trackGeo(new THREE.TorusGeometry(5.78, 0.14, 6, 28));
    beltGeo.rotateY(Math.PI / 2);
    for (const rx of [-7.8, 0, 7.8]) {
      const sFactor = rx === 0 ? 1.0 : 0.84;
      const ring = new THREE.Mesh(beltGeo, rx === 0 ? finTrimMat : neonRibMat);
      ring.position.x = rx;
      ring.scale.setScalar(sFactor);
      this.blimpGroup.add(ring);
    }

    // 4 Stylized Tail Stabilizer Fins with glowing trailing edges (at -X tail end)
    const finGeo = this.trackGeo(new THREE.BoxGeometry(5.2, 4.4, 0.32));
    const finEdgeGeo = this.trackGeo(new THREE.BoxGeometry(0.24, 4.5, 0.44));
    for (let f = 0; f < 4; f++) {
      const finHolder = new THREE.Group();
      finHolder.rotation.x = (f * Math.PI) / 2;
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.set(-12.2, 3.6, 0);
      finHolder.add(fin);

      const edge = new THREE.Mesh(finEdgeGeo, f % 2 === 0 ? finTrimMat : neonRibMat);
      edge.position.set(-14.75, 3.6, 0);
      finHolder.add(edge);

      this.blimpGroup.add(finHolder);
    }

    // Lower illuminated gondola cabin
    const gondola = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(7.2, 1.8, 2.6)), finMat);
    gondola.position.set(1.2, -6.1, 0);
    this.blimpGroup.add(gondola);

    const gondolaWin = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(5.8, 0.65, 2.72)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd166') }))
    );
    gondolaWin.position.set(1.2, -6.0, 0);
    this.blimpGroup.add(gondolaWin);

    // Crisp Illuminated Side LED Billboard Screen facing +Z (and tilted slightly downward toward highway!)
    const blimpLedTex = this.createBlimpLedTexture();
    this.blimpLedMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: blimpLedTex,
        color: new THREE.Color('#e0f2fe'),
      })
    );
    const ledScreenGeo = this.trackGeo(new THREE.PlaneGeometry(17.5, 4.4));
    const ledFrameGeo = this.trackGeo(new THREE.BoxGeometry(18.0, 4.8, 0.25));

    for (const fz of [1, -1]) {
      const screenPanel = new THREE.Group();
      screenPanel.position.set(0.6, -0.35, fz * 6.05);
      screenPanel.rotation.x = fz * 0.16; // angle slightly downward toward racers!
      if (fz < 0) screenPanel.rotation.y = Math.PI;

      const frame = new THREE.Mesh(ledFrameGeo, finTrimMat);
      frame.position.z = -0.14;
      screenPanel.add(frame);

      const screen = new THREE.Mesh(ledScreenGeo, this.blimpLedMat);
      screenPanel.add(screen);
      this.blimpGroup.add(screenPanel);
    }

    // Pulsing nose & tail navigation beacons
    const navBeaconGeo = this.trackGeo(new THREE.SphereGeometry(0.48, 8, 8));
    this.blimpBeacons = [];
    for (const [bx, by, col] of [
      [15.0, 0, '#00e5ff'],
      [-15.2, 5.8, '#ff1f8f'],
      [-15.2, -5.8, '#ffbe0b'],
    ] as Array<[number, number, string]>) {
      const bMat = this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(col) }));
      const beacon = new THREE.Mesh(navBeaconGeo, bMat);
      beacon.position.set(bx, by, 0);
      this.blimpGroup.add(beacon);
      this.blimpBeacons.push(beacon);
    }

    this.root.add(this.blimpGroup);
  }

  // ==========================================================================
  // 6. Parallax Layered Distant Skyline / Mountain Silhouettes (x = ±48..±75)
  // ==========================================================================

  private createSkyscraperWindowTexture(): THREE.CanvasTexture {
    const w = 256;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#070a18';
    ctx.fillRect(0, 0, w, h);

    const winPalette = [
      this.stop.theme.neonPrimary || '#00e5ff',
      this.stop.theme.neonSecondary || '#ff2a85',
      '#ffd166',
      '#38bdf8',
      '#c084fc',
    ];

    const winRng = createRng(hashString(`${this.stop.id}_skyline_windows`));
    const cols = 10;
    const rows = 28;
    const cellW = w / cols;
    const cellH = h / rows;

    for (let r = 1; r < rows - 1; r++) {
      const floorLitBias = winRng() > 0.25 ? 0.52 : 0.14;
      for (let c = 1; c < cols - 1; c++) {
        if (winRng() < floorLitBias) {
          ctx.fillStyle = winPalette[Math.floor(winRng() * winPalette.length)];
          ctx.globalAlpha = 0.45 + winRng() * 0.45;
          ctx.fillRect(c * cellW + 4, r * cellH + 4, cellW - 8, cellH - 8);
        }
      }
    }
    ctx.globalAlpha = 1;

    const tex = this.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  private getSkylineKind(style: LandmarkStyle): 'city' | 'mesa' | 'mountain' | 'coastal' {
    switch (style) {
      case 'desert_mesa':
      case 'canyon':
      case 'red_rock_arches':
      case 'aztec_plaza':
        return 'mesa';
      case 'pine_mountains':
      case 'snow_peaks':
      case 'volcano_island':
        return 'mountain';
      case 'palm_beach':
      case 'bayou':
      case 'coastal_lighthouse':
        return 'coastal';
      case 'skyscrapers':
      case 'neon_bridge':
      case 'historic_monument':
      case 'plains_neon':
      default:
        return 'city';
    }
  }

  private buildParallaxSkyline(): void {
    const kind = this.getSkylineKind(this.stop.theme.landmarkStyle);
    const windowTex = this.createSkyscraperWindowTexture();

    const towerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b1024,
        map: windowTex,
        emissiveMap: windowTex,
        emissive: new THREE.Color('#cbd5e1'),
        emissiveIntensity: 0.62,
        roughness: 0.45,
        metalness: 0.35,
      })
    );
    const silhouetteRockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: kind === 'mesa' ? 0x2a1426 : 0x101830,
        roughness: 0.85,
        metalness: 0.12,
        flatShading: true,
      })
    );
    const rimMatA = this.trackMat(new THREE.MeshBasicMaterial({ color: this.primaryCol.clone() }));
    const rimMatB = this.trackMat(new THREE.MeshBasicMaterial({ color: this.secondaryCol.clone() }));
    const spireBeaconMat = this.trackMat(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1e56') }));

    const clustersPerSide = 8;
    const spacing = 54;
    const span = clustersPerSide * spacing; // 432 units
    const behind = 72;

    this.skylineClusters = [];

    for (let i = 0; i < clustersPerSide; i++) {
      for (const side of [-1, 1] as const) {
        const isDeepLayer = i % 2 === 1;
        const xDist = isDeepLayer ? 63 + this.rng() * 11 : 48 + this.rng() * 9;
        const parallaxFactor = isDeepLayer ? 0.56 : 0.74;
        const anchorZ = -i * spacing + (side === 1 ? -24 : 0) + 28;

        const group = new THREE.Group();
        group.position.set(side * xDist, -0.2, anchorZ);

        const beacons: THREE.Mesh[] = [];
        const rimMat = (i + (side > 0 ? 1 : 0)) % 2 === 0 ? rimMatA : rimMatB;

        if (kind === 'city' || kind === 'coastal') {
          // Cluster of 3 towering skyscrapers with twinkling neon windows + glowing rooftop trims & radio spires!
          const towerCount = 3;
          for (let t = 0; t < towerCount; t++) {
            const tw = 7.5 + this.rng() * 6.5;
            const td = 7.5 + this.rng() * 6.5;
            const th = (isDeepLayer ? 38 : 26) + this.rng() * 28;
            const ox = (t - 1) * 4.5 * side + (this.rng() - 0.5) * 4;
            const oz = (t - 1) * 14 + (this.rng() - 0.5) * 5;

            const towerGeo = this.trackGeo(new THREE.BoxGeometry(tw, th, td));
            const tower = new THREE.Mesh(towerGeo, towerMat);
            tower.position.set(ox, th * 0.5, oz);
            group.add(tower);

            // Neon crown rim around rooftop
            const crownGeo = this.trackGeo(new THREE.BoxGeometry(tw + 0.35, 0.55, td + 0.35));
            const crown = new THREE.Mesh(crownGeo, t % 2 === 0 ? rimMatA : rimMatB);
            crown.position.set(ox, th - 0.3, oz);
            group.add(crown);

            // Tall rooftop spire + blinking aviation beacon on tallest tower
            if (t === 1) {
              const spireH = 9 + this.rng() * 9;
              const spireGeo = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.38, spireH, 6));
              const spire = new THREE.Mesh(spireGeo, rimMat);
              spire.position.set(ox, th + spireH * 0.5, oz);
              group.add(spire);

              const beacon = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.55, 8, 8)), spireBeaconMat);
              beacon.position.set(ox, th + spireH + 0.35, oz);
              group.add(beacon);
              beacons.push(beacon);
            }
          }

          // For coastal stops, also add a glowing distant Ferris wheel / waterfront arch accent on alternating clusters!
          if (kind === 'coastal' && i % 2 === 0) {
            const wheelR = 13;
            const wheelGeo = this.trackGeo(new THREE.TorusGeometry(wheelR, 0.35, 6, 20));
            const wheel = new THREE.Mesh(wheelGeo, rimMatB);
            wheel.position.set(-side * 4, wheelR + 4, 8);
            wheel.rotation.y = Math.PI * 0.5;
            group.add(wheel);

            const innerWheelGeo = this.trackGeo(new THREE.TorusGeometry(wheelR * 0.58, 0.22, 6, 16));
            const innerWheel = new THREE.Mesh(innerWheelGeo, rimMatA);
            innerWheel.position.copy(wheel.position);
            innerWheel.rotation.y = Math.PI * 0.5;
            group.add(innerWheel);
          }
        } else if (kind === 'mesa') {
          // Monumental terraced desert mesas / canyon buttes / Aztec horizon silhouettes with glowing neon ridge strata!
          const tiers = 3;
          let curY = 0;
          const baseRadius = 15 + this.rng() * 8;
          for (let t = 0; t < tiers; t++) {
            const h = 9 + this.rng() * 9;
            const rTop = baseRadius * (0.76 - t * 0.18);
            const rBot = baseRadius * (0.98 - t * 0.18);
            const segs = this.stop.theme.landmarkStyle === 'aztec_plaza' ? 4 : 7;
            const rockGeo = this.trackGeo(new THREE.CylinderGeometry(rTop, rBot, h, segs));
            const rock = new THREE.Mesh(rockGeo, silhouetteRockMat);
            rock.position.set(0, curY + h * 0.5, 0);
            rock.rotation.y = Math.PI * 0.25;
            group.add(rock);

            // Glowing neon geological ridge line tracing each mesa terrace!
            const ridgeGeo = this.trackGeo(new THREE.CylinderGeometry(rTop + 0.25, rTop + 0.25, 0.48, segs));
            const ridge = new THREE.Mesh(ridgeGeo, t % 2 === 0 ? rimMatA : rimMatB);
            ridge.position.set(0, curY + h - 0.15, 0);
            ridge.rotation.y = Math.PI * 0.25;
            group.add(ridge);

            curY += h;
          }

          // Distant flanking skyline tower/butte for dense layered horizon
          const sideButteH = 16 + this.rng() * 14;
          const sideButteGeo = this.trackGeo(new THREE.CylinderGeometry(6.5, 10.5, sideButteH, 6));
          const sideButte = new THREE.Mesh(sideButteGeo, silhouetteRockMat);
          sideButte.position.set(side * 6, sideButteH * 0.5, 22);
          group.add(sideButte);

          const sideRidge = new THREE.Mesh(
            this.trackGeo(new THREE.CylinderGeometry(6.7, 6.7, 0.45, 6)),
            rimMat
          );
          sideRidge.position.set(side * 6, sideButteH - 0.15, 22);
          group.add(sideRidge);
        } else {
          // Towering jagged neon-rimmed alpine mountain range silhouettes!
          for (let p = 0; p < 3; p++) {
            const peakH = (isDeepLayer ? 42 : 30) + this.rng() * 28;
            const peakR = 14 + this.rng() * 9;
            const oz = (p - 1) * 18;
            const ox = (p === 1 ? 0 : side * 4.5);

            const peakGeo = this.trackGeo(new THREE.ConeGeometry(peakR, peakH, 5));
            const peak = new THREE.Mesh(peakGeo, silhouetteRockMat);
            peak.position.set(ox, peakH * 0.5, oz);
            peak.rotation.y = p * 0.8;
            group.add(peak);

            // Crisp neon rim edges outlining the faceted mountain ridges!
            const edgeGeo = this.trackGeo(new THREE.EdgesGeometry(peakGeo, 20));
            const edgeMat = this.trackMat(
              new THREE.LineBasicMaterial({
                color: p % 2 === 0 ? this.primaryCol.clone() : this.secondaryCol.clone(),
                transparent: true,
                opacity: 0.65,
              })
            );
            const wireframe = new THREE.LineSegments(edgeGeo, edgeMat);
            wireframe.position.copy(peak.position);
            wireframe.rotation.copy(peak.rotation);
            group.add(wireframe);
          }
        }

        this.root.add(group);
        this.skylineClusters.push({
          group,
          side,
          anchorZ,
          parallaxFactor,
          span,
          behind,
          beacons,
          phase: this.rng() * Math.PI * 2,
        });
      }
    }
  }

  // ==========================================================================
  // Per-Frame Living World Animation & Smooth Recycling Around focusZ
  // ==========================================================================

  public update(dt: number, time: number, focusZ: number, inSnatchZone: boolean): void {
    if (this.disposed) return;

    const safeDt = Math.min(Math.max(dt, 0), 0.05);
    const snatchBoost = inSnatchZone ? 1.0 : 0.0;

    // ------------------------------------------------------------------------
    // 1. Guardrails & Festival String Lights
    // ------------------------------------------------------------------------
    const ledPulse = 0.78 + Math.sin(time * (inSnatchZone ? 11.0 : 4.2)) * 0.22;
    if (inSnatchZone) {
      const mix = 0.5 + 0.5 * Math.sin(time * 9.0);
      this.guardrailLedMatA.color.copy(this.snatchPink).lerp(this.snatchGold, mix);
      this.guardrailLedMatB.color.copy(this.snatchGold).lerp(this.primaryCol, 1 - mix);
    } else {
      this.guardrailLedMatA.color.copy(this.primaryCol).multiplyScalar(ledPulse);
      this.guardrailLedMatB.color.copy(this.secondaryCol).multiplyScalar(0.8 + Math.cos(time * 4.2) * 0.2);
    }

    for (const seg of this.guardrailSegments) {
      seg.z = wrapZ(seg.z, focusZ, this.guardrailSpan, 44);
      seg.group.position.z = seg.z;
    }

    // Update all 168 instanced glowing festival bulbs with chasing marquee twinkle
    for (let idx = 0; idx < this.festoonBulbCount; idx++) {
      const m = this.festoonBulbMeta[idx];
      const segZ = this.guardrailSegments[m.segIndex].z;
      const wave = 0.8 + 0.32 * Math.sin(time * (inSnatchZone ? 10.5 : 5.2) - idx * 0.55);

      this.dummy.position.set(m.localX, m.localY, segZ + m.localZ);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(wave);
      this.dummy.updateMatrix();
      this.festoonBulbInst.setMatrixAt(idx, this.dummy.matrix);

      if (inSnatchZone) {
        const shift = (m.colorIndex + Math.floor(time * 6)) % this.festivalPalette.length;
        this.festoonBulbInst.setColorAt(idx, this.festivalPalette[shift]);
      } else {
        this.festoonBulbInst.setColorAt(idx, this.festivalPalette[m.colorIndex]);
      }
    }
    this.festoonBulbInst.instanceMatrix.needsUpdate = true;
    if (this.festoonBulbInst.instanceColor) {
      this.festoonBulbInst.instanceColor.needsUpdate = true;
    }

    // ------------------------------------------------------------------------
    // 2. Cheering Crowd Grandstands, 168 Spectators & Camera Strobe Flashes
    // ------------------------------------------------------------------------
    const bassBeat = 1.0 + Math.abs(Math.sin(time * (inSnatchZone ? 12.0 : 7.2))) * (inSnatchZone ? 0.24 : 0.14);
    if (!this.liteMode) {
    for (const plat of this.crowdPlatforms) {
      plat.z = wrapZ(plat.z, focusZ, this.crowdSpan, 48);
      plat.group.position.z = plat.z;
      for (const ring of plat.wooferRings) {
        ring.scale.setScalar(bassBeat);
      }
    }

    const freqMult = inSnatchZone ? 1.48 : 1.0;
    const ampMult = inSnatchZone ? 1.4 : 1.0;

    for (let i = 0; i < this.spectators.length; i++) {
      const sp = this.spectators[i];
      const platZ = this.crowdPlatforms[sp.platformIndex].z;
      const wz = platZ + sp.localZ;

      const bounce = Math.abs(Math.sin(time * sp.jumpSpeed * freqMult + sp.phase)) * sp.jumpAmp * ampMult;
      const sway = Math.sin(time * sp.waveSpeed * 0.5 + sp.phase) * 0.14;
      const faceYaw = sp.side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      // Subtle head-turn tracking the racer passing by
      const trackBias = Math.max(-0.35, Math.min(0.35, (focusZ - wz) * 0.012)) * sp.side;

      // Body instance
      this.dummy.position.set(sp.localX, sp.localY + bounce, wz);
      this.dummy.rotation.set(0, faceYaw + trackBias, sway * 0.5);
      this.dummy.scale.set(sp.scale, sp.scale * (1 + bounce * 0.22), sp.scale);
      this.dummy.updateMatrix();
      this.specBodyInst.setMatrixAt(i, this.dummy.matrix);

      // Head instance
      this.dummy.position.set(sp.localX, sp.localY + bounce + 1.24 * sp.scale, wz);
      this.dummy.rotation.set(0, faceYaw + trackBias * 1.4, sway * 0.8);
      this.dummy.scale.setScalar(sp.scale);
      this.dummy.updateMatrix();
      this.specHeadInst.setMatrixAt(i, this.dummy.matrix);

      // Glowing neon glowstick / foam finger waving wildly overhead!
      const waveAngle = Math.sin(time * sp.waveSpeed * freqMult + sp.phase) * (inSnatchZone ? 0.92 : 0.62);
      const sideReach = -sp.side * 0.22;
      this.dummy.position.set(
        sp.localX + sideReach,
        sp.localY + bounce + 1.02 * sp.scale,
        wz + 0.24 * sp.side
      );
      this.dummy.rotation.set(waveAngle, faceYaw, sp.side * (0.28 + Math.cos(time * sp.waveSpeed + sp.phase) * 0.25));
      this.dummy.scale.setScalar(sp.scale * (inSnatchZone ? 1.18 : 1.0));
      this.dummy.updateMatrix();
      this.specStickInst.setMatrixAt(i, this.dummy.matrix);

      if (inSnatchZone) {
        const pulseMix = 0.5 + 0.5 * Math.sin(time * 10 + sp.phase);
        this.tempColor.copy(sp.baseStickColor).lerp(this.snatchGold, pulseMix * 0.55);
        this.specStickInst.setColorAt(i, this.tempColor);
      } else {
        this.specStickInst.setColorAt(i, sp.baseStickColor);
      }
    }
    this.specBodyInst.instanceMatrix.needsUpdate = true;
    this.specHeadInst.instanceMatrix.needsUpdate = true;
    this.specStickInst.instanceMatrix.needsUpdate = true;
    if (this.specStickInst.instanceColor) {
      this.specStickInst.instanceColor.needsUpdate = true;
    }

    // Update sparkling camera strobe pops across the crowd
    for (let i = 0; i < this.flashes.length; i++) {
      const fl = this.flashes[i];
      if (fl.cooldown > 0) {
        fl.cooldown -= safeDt * (inSnatchZone ? 2.1 : 1.0);
        if (fl.cooldown <= 0) {
          fl.spectatorIndex = Math.floor(this.rng() * this.spectators.length);
          fl.timer = fl.duration;
        }
        this.dummy.position.set(0, -100, focusZ);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.flashInst.setMatrixAt(i, this.dummy.matrix);
      } else {
        fl.timer -= safeDt;
        if (fl.timer <= 0) {
          fl.cooldown = (inSnatchZone ? 0.25 : 0.55) + this.rng() * 1.1;
          this.dummy.position.set(0, -100, focusZ);
          this.dummy.scale.setScalar(0.0001);
          this.dummy.updateMatrix();
          this.flashInst.setMatrixAt(i, this.dummy.matrix);
        } else {
          const tNorm = fl.timer / fl.duration; // 1 -> 0
          const flashScale = Math.sin(tNorm * Math.PI) * 1.55;
          const sp = this.spectators[fl.spectatorIndex];
          const platZ = this.crowdPlatforms[sp.platformIndex].z;
          this.dummy.position.set(
            sp.localX - sp.side * 0.35,
            sp.localY + 1.35 * sp.scale,
            platZ + sp.localZ
          );
          this.dummy.rotation.set(time * 8 + i, time * 11, 0);
          this.dummy.scale.setScalar(Math.max(0.001, flashScale));
          this.dummy.updateMatrix();
          this.flashInst.setMatrixAt(i, this.dummy.matrix);
        }
      }
    }
    this.flashInst.instanceMatrix.needsUpdate = true;
    }

    // ------------------------------------------------------------------------
    // 3. Vibrant Animated Roadside Neon Billboards
    // ------------------------------------------------------------------------
    for (const bb of this.billboards) {
      bb.z = wrapZ(bb.z, focusZ, this.billboardSpan, 50);
      bb.group.position.z = bb.z;

      const pulseA = 0.78 + 0.22 * Math.sin(time * (inSnatchZone ? 8.5 : 3.4) + bb.phase);
      const pulseB = 0.65 + 0.35 * Math.sin(time * (inSnatchZone ? 12.0 : 5.5) + bb.phase + 1.3);
      bb.accentMats[0].color.copy(bb.baseColors[0]).multiplyScalar(pulseA);
      bb.accentMats[1].color.copy(bb.baseColors[1]).multiplyScalar(pulseB);
    }

    // ------------------------------------------------------------------------
    // 4. Parallel Service Highways, 12 Synthwave Cars & Elevated Sky-Train
    // ------------------------------------------------------------------------
    if (!this.liteMode) {
    this.serviceRoadLeft.position.z = focusZ - 160;
    this.serviceRoadRight.position.z = focusZ - 160;
    this.serviceRoadTex.offset.y = (-focusZ / 480) * 24;

    for (const car of this.trafficCars) {
      car.z += car.velZ * safeDt;
      car.z = wrapZ(car.z, focusZ, this.trafficSpan, 58);
      const hoverBob = Math.sin(time * 5.0 + car.bobPhase) * 0.055;
      car.group.position.set(car.laneX, 0.36 + hoverBob, car.z);
    }

    // Elevated monorail track & pylons
    this.monorailTrack.position.z = focusZ - 160;
    for (const py of this.monorailPylons) {
      py.z = wrapZ(py.z, focusZ, this.monorailPylonSpan, 50);
      py.group.position.z = py.z;
    }

    // Gliding 5-car Neon Sky-Train
    const trainVel = this.skyTrainSpeed * (inSnatchZone ? 1.25 : 1.0);
    this.skyTrainZ += trainVel * safeDt;
    this.skyTrainZ = wrapZ(this.skyTrainZ, focusZ, 400, 95);
    this.skyTrainGroup.position.z = this.skyTrainZ;

    // ------------------------------------------------------------------------
    // 5. 8 Sweeping Concert Sky Searchlights & Floating Neon Tour Blimp
    // ------------------------------------------------------------------------
    for (const sl of this.searchlights) {
      sl.z = wrapZ(sl.z, focusZ, this.searchlightSpan, 46);
      sl.baseGroup.position.z = sl.z;

      const sweepMult = inSnatchZone ? 1.55 : 1.0;
      const swayZ = Math.sin(time * sl.speedZ * sweepMult + sl.phase) * 0.42 - sl.side * 0.24;
      const swayX = Math.cos(time * sl.speedX * sweepMult + sl.phase * 1.3) * 0.34;
      sl.pivot.rotation.set(swayX, 0, swayZ);

      // Silky atmospheric breathing opacity capped strictly within 0.11..0.16
      const opPulse = sl.baseOpacity + Math.sin(time * 2.8 + sl.phase) * 0.015 + snatchBoost * 0.015;
      sl.coneMat.opacity = Math.max(0.11, Math.min(0.16, opPulse));
    }

    // Floating Neon Tour Blimp drifting smoothly across the upper sky ahead of focusZ
    const driftX = Math.sin(time * 0.17) * 34;
    const driftY = 44 + Math.sin(time * 0.65) * 2.2;
    const driftZ = focusZ - 158 + Math.cos(time * 0.21) * 22;
    this.blimpGroup.position.set(driftX, driftY, driftZ);
    // Subtle nose heading & bank matching horizontal drift velocity
    const dxVel = Math.cos(time * 0.17);
    this.blimpGroup.rotation.y = dxVel * 0.18;
    this.blimpGroup.rotation.z = -dxVel * 0.06;

    for (let b = 0; b < this.blimpBeacons.length; b++) {
      const blink = 0.72 + 0.55 * Math.sin(time * (inSnatchZone ? 10 : 5) + b * 2.1);
      this.blimpBeacons[b].scale.setScalar(Math.max(0.35, blink));
    }

    }

    // ------------------------------------------------------------------------
    // 6. Parallax Layered Distant Skyline / Mountain Silhouettes
    // ------------------------------------------------------------------------
    for (const sc of this.skylineClusters) {
      const effectiveFocusZ = focusZ * sc.parallaxFactor;
      sc.anchorZ = wrapZ(sc.anchorZ, effectiveFocusZ, sc.span, sc.behind);
      sc.group.position.z = focusZ + (sc.anchorZ - effectiveFocusZ);

      // Blinking rooftop skyscraper aviation beacons
      for (let b = 0; b < sc.beacons.length; b++) {
        const pulse = Math.sin(time * 3.6 + sc.phase + b) > 0.2 ? 1.15 : 0.35;
        sc.beacons[b].scale.setScalar(pulse);
      }
    }
  }

  // ==========================================================================
  // Complete Resource Cleanup
  // ==========================================================================

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.worldGroup.remove(this.root);

    for (const geo of this.geometries) {
      geo.dispose();
    }
    this.geometries.length = 0;

    for (const mat of this.materials) {
      mat.dispose();
    }
    this.materials.length = 0;

    for (const tex of this.textures) {
      tex.dispose();
    }
    this.textures.length = 0;
    this.billboardTexCache.clear();

    this.guardrailSegments = [];
    this.crowdPlatforms = [];
    this.spectators = [];
    this.flashes = [];
    this.billboards = [];
    this.trafficCars = [];
    this.monorailPylons = [];
    this.searchlights = [];
    this.skylineClusters = [];
  }
}
