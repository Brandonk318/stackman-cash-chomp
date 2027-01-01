import * as THREE from 'three';
import {
  BODY_COLORS,
  CREW_PRESETS,
  HAIR_STYLES,
  JACKETS,
  SHADES,
  TRAFFIC_SIGN_BOARDS,
  resolveEquippedGear,
} from '../data/gear';
import { gameStore, type GearCategory } from '../data/store';
import { audioEngine } from '../engine/AudioEngine';
import { createPegmanRig, type PegmanRig } from '../engine/meshes';
import type {
  BodyColorItem,
  CharacterBodyType,
  CrewPreset,
  EquippedGear,
  HairStyleItem,
  JacketItem,
  PlayerSaveData,
  ShadeItem,
  TrafficSignBoard,
  TrickAnimType,
} from '../types';

type PreviewEmoteKey = 'sprint' | 'flip' | 'twirl' | 'dance' | 'taunt' | 'win';

interface CategoryTabSpec {
  id: GearCategory;
  label: string;
  count: number;
}

interface PreviewAnimSpec {
  animType: TrickAnimType | 'run' | 'win_dance';
  duration: number;
  hopHeight: number;
  isAir: boolean;
  boardVisible: boolean;
}

const CATEGORY_TABS: CategoryTabSpec[] = [
  { id: 'crew', label: '👤 CHARACTERS', count: CREW_PRESETS.length },
  { id: 'board', label: '🚦 TRAFFIC SIGNS', count: TRAFFIC_SIGN_BOARDS.length },
  { id: 'hair', label: '🔥 FLAMING HAIR', count: HAIR_STYLES.length },
  { id: 'shades', label: '🕶️ SHADES', count: SHADES.length },
  { id: 'jacket', label: '🧥 SUITS', count: JACKETS.length },
  { id: 'body', label: '🎨 STACKMAN COLORS', count: BODY_COLORS.length },
];

const PREVIEW_CYCLES: Record<Exclude<PreviewEmoteKey, 'sprint'>, PreviewAnimSpec[]> = {
  flip: [
    { animType: 'double_flip', duration: 1.05, hopHeight: 0.95, isAir: true, boardVisible: true },
    { animType: 'frontflip', duration: 0.78, hopHeight: 0.78, isAir: true, boardVisible: true },
    { animType: 'superman', duration: 1.15, hopHeight: 1.0, isAir: true, boardVisible: true },
    { animType: 'corkscrew', duration: 0.96, hopHeight: 0.9, isAir: true, boardVisible: true },
  ],
  twirl: [
    { animType: 'spin720', duration: 0.95, hopHeight: 0.85, isAir: true, boardVisible: true },
    { animType: 'vortex1080', duration: 1.2, hopHeight: 0.95, isAir: true, boardVisible: true },
    { animType: 'heli_grind', duration: 0.95, hopHeight: 0.82, isAir: true, boardVisible: true },
  ],
  dance: [
    { animType: 'salsa', duration: 1.3, hopHeight: 0.08, isAir: false, boardVisible: true },
    { animType: 'moonwalk', duration: 1.3, hopHeight: 0.05, isAir: false, boardVisible: true },
    { animType: 'shuffle', duration: 1.25, hopHeight: 0.06, isAir: false, boardVisible: true },
    { animType: 'windmill', duration: 1.25, hopHeight: 0.65, isAir: true, boardVisible: true },
  ],
  taunt: [
    { animType: 'dab_kick', duration: 1.0, hopHeight: 0.16, isAir: false, boardVisible: true },
    { animType: 'finger_guns', duration: 1.05, hopHeight: 0.08, isAir: false, boardVisible: true },
    { animType: 'hair_whip', duration: 0.9, hopHeight: 0.1, isAir: false, boardVisible: true },
    { animType: 'crown_flex', duration: 1.2, hopHeight: 0.2, isAir: false, boardVisible: true },
  ],
  win: [{ animType: 'win_dance', duration: 2.4, hopHeight: 0.12, isAir: false, boardVisible: true }],
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getSignSwatchStyle(board: TrafficSignBoard): string {
  const base = `background:${board.bgColor};color:${board.textColor};border-color:${board.borderColor};box-shadow:0 0 12px ${board.neonGlow}88;`;
  switch (board.shape) {
    case 'octagon':
      return `${base}clip-path:polygon(30% 0%,70% 0%,100% 30%,100% 70%,70% 100%,30% 100%,0% 70%,0% 30%);border-radius:0;`;
    case 'triangle':
      return `${base}clip-path:polygon(4% 10%,96% 10%,50% 96%);border-radius:0;padding-bottom:10px;`;
    case 'diamond':
      return `${base}transform:rotate(45deg) scale(0.78);border-radius:6px;`;
    case 'circle':
      return `${base}border-radius:50%;`;
    case 'shield':
      return `${base}border-radius:8px 8px 22px 22px;`;
    default:
      return `${base}border-radius:9px;`;
  }
}

export class WorkshopUI {
  private container: HTMLElement;
  private activeCategory: GearCategory = 'crew';
  private unsubscribeStore: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;

  // DOM refs
  private canvasHost!: HTMLDivElement;
  private loadoutPillEl!: HTMLDivElement;
  private boardStatsStripEl!: HTMLDivElement;
  private catTabsEl!: HTMLDivElement;
  private gearGridEl!: HTMLDivElement;
  private emoteStatusEl!: HTMLDivElement;
  private sprintBtnEl: HTMLButtonElement | null = null;

  // Three.js Turntable
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private turntableGroup: THREE.Group | null = null;
  private pegmanRig: PegmanRig | null = null;
  private pedestalRings: THREE.Mesh[] = [];
  private sparkPoints: THREE.Points | null = null;
  private sparkBasePositions: Float32Array | null = null;

  // Animation & Orbit state
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private orbitYaw = Math.PI + 0.38; // Start at stylish 3/4 front hero angle
  private orbitVelocity = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastEquippedSignature = '';

  // Preview Emote & On-Foot Sprint State
  private sprintMode = false;
  private activePreview: {
    spec: PreviewAnimSpec;
    elapsed: number;
    label: string;
  } | null = null;
  private previewCycleIndex: Record<Exclude<PreviewEmoteKey, 'sprint'>, number> = {
    flip: 0,
    twirl: 0,
    dance: 0,
    taunt: 0,
    win: 0,
  };

  // Bound listeners
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.boundPointerMove = this.onPointerMove.bind(this);
    this.boundPointerUp = this.onPointerUp.bind(this);

    this.buildDom();
    this.initThreeStage();
    this.syncFromStore(gameStore.getState(), true);

    this.unsubscribeStore = gameStore.subscribe((state) => {
      this.syncFromStore(state, false);
    });

    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerUp);
  }

  private buildDom(): void {
    this.container.innerHTML = '';

    const layout = document.createElement('div');
    layout.className = 'workshop-layout';

    // ── LEFT: LIVE 3D TURNTABLE STAGE ────────────────────────────────────────
    const stage = document.createElement('section');
    stage.className = 'workshop-stage';

    const stageHeader = document.createElement('div');
    stageHeader.className = 'workshop-stage-header';

    this.loadoutPillEl = document.createElement('div');
    this.loadoutPillEl.className = 'workshop-loadout-pill';
    stageHeader.appendChild(this.loadoutPillEl);

    const hintPill = document.createElement('div');
    hintPill.className = 'workshop-orbit-hint';
    hintPill.innerHTML = `<span>🔄 DRAG TO ORBIT 360°</span>`;
    stageHeader.appendChild(hintPill);

    stage.appendChild(stageHeader);

    this.canvasHost = document.createElement('div');
    this.canvasHost.className = 'workshop-canvas-host';
    this.canvasHost.addEventListener('pointerdown', (e) => {
      audioEngine.unlock();
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.orbitVelocity = 0;
      this.canvasHost.classList.add('dragging');
    });
    stage.appendChild(this.canvasHost);

    // Floating Emote Status Toast inside stage
    this.emoteStatusEl = document.createElement('div');
    this.emoteStatusEl.className = 'workshop-emote-toast hidden';
    stage.appendChild(this.emoteStatusEl);

    // Interactive Preview Emote Bar + Equipped Loadout Stats Footer
    const previewDock = document.createElement('div');
    previewDock.className = 'workshop-preview-dock';

    const previewBar = document.createElement('div');
    previewBar.className = 'workshop-preview-bar workshop-preview-bar-inline';
    previewBar.innerHTML = `
      <button type="button" class="preview-action-btn preview-sprint-btn" data-emote="sprint">👟 TEST SPRINT</button>
      <button type="button" class="preview-action-btn" data-emote="flip">🔥 TEST FLIP</button>
      <button type="button" class="preview-action-btn" data-emote="twirl">🌪️ TEST TWIRL</button>
      <button type="button" class="preview-action-btn" data-emote="dance">💃 TEST DANCE</button>
      <button type="button" class="preview-action-btn" data-emote="taunt">😎 TEST TAUNT</button>
      <button type="button" class="preview-action-btn" data-emote="win">🏆 WIN POSE</button>
    `;
    this.sprintBtnEl = previewBar.querySelector('.preview-sprint-btn') as HTMLButtonElement;
    previewBar.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-emote]');
      if (!btn) return;
      const emote = btn.dataset.emote as PreviewEmoteKey;
      this.triggerPreviewEmote(emote);
    });
    previewDock.appendChild(previewBar);

    this.boardStatsStripEl = document.createElement('div');
    this.boardStatsStripEl.className = 'workshop-loadout-summary';
    previewDock.appendChild(this.boardStatsStripEl);

    stage.appendChild(previewDock);

    // ── RIGHT: GEAR CATALOG & TRAFFIC-SIGN SHOP ──────────────────────────────
    const catalog = document.createElement('section');
    catalog.className = 'workshop-catalog';

    // ── AVATAR CREATION STATION BAR (Live Suit & Character Color Customizer) ─
    const creatorBar = document.createElement('div');
    creatorBar.className = 'avatar-creator-bar';
    const swatches = [
      { name: 'Classic White', hex: '#f5f7fb' },
      { name: '24K Gold', hex: '#f5b800' },
      { name: 'Cyber Cyan', hex: '#00f5ff' },
      { name: 'Hot Pink', hex: '#ff2a85' },
      { name: 'Cash Green', hex: '#10b981' },
      { name: 'Crimson', hex: '#ef4444' },
      { name: 'Royal Violet', hex: '#7c3aed' },
      { name: 'Stealth Black', hex: '#0f172a' },
    ];
    creatorBar.innerHTML = `
      <div class="avatar-creator-head">
        <span class="avatar-creator-title">✨ STACKMAN AVATAR CREATION STATION</span>
        <div class="avatar-creator-actions">
          <button type="button" class="avatar-mini-btn" data-avatar-random>🎲 RANDOMIZE</button>
          <button type="button" class="avatar-mini-btn" data-avatar-reset>↺ WHITE SUIT</button>
        </div>
      </div>
      <div class="avatar-body-types" data-body-types>
        <button type="button" class="avatar-body-btn active" data-body-type="classic">🧍 CLASSIC</button>
        <button type="button" class="avatar-body-btn" data-body-type="bubble">🫧 BUBBLE</button>
        <button type="button" class="avatar-body-btn" data-body-type="stickman">✏️ STICKMAN</button>
        <button type="button" class="avatar-body-btn" data-body-type="mech">🤖 MECH</button>
      </div>
      <div class="avatar-creator-controls">
        <label class="avatar-color-picker">
          <span>SUIT & TRAIL</span>
          <input type="color" value="#f5f7fb" data-suit-color />
        </label>
        <label class="avatar-color-picker">
          <span>HEAD COLOR</span>
          <input type="color" value="#ffbe0b" data-body-color />
        </label>
        <div class="avatar-swatches">
          ${swatches
            .map(
              (sw) =>
                `<button type="button" class="avatar-swatch" data-swatch="${sw.hex}" title="${sw.name}" style="background:${sw.hex}"></button>`
            )
            .join('')}
        </div>
      </div>
    `;
    const suitInput = creatorBar.querySelector<HTMLInputElement>('[data-suit-color]');
    const bodyInput = creatorBar.querySelector<HTMLInputElement>('[data-body-color]');
    suitInput?.addEventListener('input', () => {
      gameStore.setCustomAvatarColors(suitInput.value, undefined);
    });
    bodyInput?.addEventListener('input', () => {
      gameStore.setCustomAvatarColors(undefined, bodyInput.value);
    });
    creatorBar.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const bodyBtn = target.closest<HTMLButtonElement>('[data-body-type]');
      if (bodyBtn?.dataset.bodyType) {
        audioEngine.unlock();
        audioEngine.playUiClick();
        const bt = bodyBtn.dataset.bodyType as CharacterBodyType;
        gameStore.setBodyType(bt);
        creatorBar.querySelectorAll<HTMLButtonElement>('[data-body-type]').forEach((b) => {
          b.classList.toggle('active', b.dataset.bodyType === bt);
        });
        return;
      }
      const swatchBtn = target.closest<HTMLButtonElement>('[data-swatch]');
      if (swatchBtn?.dataset.swatch) {
        audioEngine.unlock();
        audioEngine.playUiClick();
        const hex = swatchBtn.dataset.swatch;
        if (suitInput) suitInput.value = hex;
        gameStore.setCustomAvatarColors(hex, undefined);
        return;
      }
      if (target.closest('[data-avatar-random]')) {
        audioEngine.unlock();
        audioEngine.playUiClick();
        const pick = swatches[Math.floor(Math.random() * swatches.length)].hex;
        const headPick = swatches[Math.floor(Math.random() * swatches.length)].hex;
        if (suitInput) suitInput.value = pick;
        if (bodyInput) bodyInput.value = headPick;
        const bTypes: CharacterBodyType[] = ['classic', 'bubble', 'stickman', 'mech'];
        const randBt = bTypes[Math.floor(Math.random() * bTypes.length)];
        gameStore.setBodyType(randBt);
        gameStore.setCustomAvatarColors(pick, headPick);
        creatorBar.querySelectorAll<HTMLButtonElement>('[data-body-type]').forEach((b) => b.classList.toggle('active', b.dataset.bodyType === randBt));
        return;
      }
      if (target.closest('[data-avatar-reset]')) {
        audioEngine.unlock();
        audioEngine.playUiClick();
        if (suitInput) suitInput.value = '#f5f7fb';
        if (bodyInput) bodyInput.value = '#ffbe0b';
        gameStore.setBodyType('classic');
        gameStore.setCustomAvatarColors('', '');
        creatorBar.querySelectorAll<HTMLButtonElement>('[data-body-type]').forEach((b) => b.classList.toggle('active', b.dataset.bodyType === 'classic'));
      }
    });
    catalog.appendChild(creatorBar);

    this.catTabsEl = document.createElement('div');
    this.catTabsEl.className = 'workshop-cat-tabs';
    this.catTabsEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cat]');
      if (!btn) return;
      const cat = btn.dataset.cat as GearCategory;
      if (cat && cat !== this.activeCategory) {
        audioEngine.unlock();
        audioEngine.playUiClick();
        this.activeCategory = cat;
        this.renderCategoryTabs();
        this.renderCatalogGrid(gameStore.getState());
      }
    });
    catalog.appendChild(this.catTabsEl);

    this.gearGridEl = document.createElement('div');
    this.gearGridEl.className = 'gear-grid';
    this.gearGridEl.addEventListener('click', (e) => this.handleGearGridClick(e));
    catalog.appendChild(this.gearGridEl);

    layout.appendChild(stage);
    layout.appendChild(catalog);
    this.container.appendChild(layout);

    this.renderCategoryTabs();
  }

  private initThreeStage(): void {
    const width = Math.max(120, this.canvasHost.clientWidth || 360);
    const height = Math.max(140, this.canvasHost.clientHeight || 280);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060b1c, 0.045);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 1.85, 4.85);
    camera.lookAt(0, 1.15, 0);
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    this.canvasHost.appendChild(renderer.domElement);
    this.renderer = renderer;

    // Studio Collectible Vinyl-Figurine Lighting Rig
    // Soft overhead studio dome fill for smooth color fidelity on Pegman & Sign
    const hemi = new THREE.HemisphereLight(0xdcecff, 0x1a1234, 0.85);
    scene.add(hemi);

    const overheadFill = new THREE.DirectionalLight(0xeef6ff, 0.72);
    overheadFill.position.set(0.2, 6.8, 1.6);
    scene.add(overheadFill);

    // Sculptural warm front-3/4 key light for clean vinyl specular highlights
    const keyLight = new THREE.DirectionalLight(0xfff4e2, 1.48);
    keyLight.position.set(3.0, 4.9, 4.2);
    scene.add(keyLight);

    // Balanced cyan, amber & magenta rim lights framing silhouette & flame crown
    const cyanRim = new THREE.PointLight(0x00f0ff, 3.6, 13, 1.7);
    cyanRim.position.set(-3.3, 2.6, -1.8);
    scene.add(cyanRim);

    const magentaRim = new THREE.PointLight(0xff2a9d, 3.3, 13, 1.7);
    magentaRim.position.set(3.3, 2.2, -1.6);
    scene.add(magentaRim);

    const amberRim = new THREE.PointLight(0xffa726, 2.7, 10, 1.8);
    amberRim.position.set(-1.6, 0.85, 2.7);
    scene.add(amberRim);

    // Subtle Synthwave Workshop Floor Grid
    const grid = new THREE.GridHelper(22, 24, 0x00f0ff, 0x162448);
    grid.position.y = -0.34;
    const gridMat = grid.material as THREE.Material;
    if (gridMat) {
      gridMat.transparent = true;
      gridMat.opacity = 0.28;
    }
    scene.add(grid);

    // Glowing Circular Neon Pedestal
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.y = -0.17;

    const baseGeo = new THREE.CylinderGeometry(1.56, 1.82, 0.34, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0c142a,
      metalness: 0.76,
      roughness: 0.28,
      emissive: 0x061028,
      emissiveIntensity: 0.32,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    pedestalGroup.add(baseMesh);

    const topPlateGeo = new THREE.CylinderGeometry(1.48, 1.48, 0.03, 48);
    const topPlateMat = new THREE.MeshStandardMaterial({
      color: 0x101c3a,
      metalness: 0.82,
      roughness: 0.2,
      emissive: 0x002c48,
      emissiveIntensity: 0.38,
    });
    const topPlate = new THREE.Mesh(topPlateGeo, topPlateMat);
    topPlate.position.y = 0.175;
    pedestalGroup.add(topPlate);

    const ringSpecs = [
      { r: 1.54, tube: 0.03, y: 0.18, color: 0x00f0ff },
      { r: 1.78, tube: 0.025, y: -0.14, color: 0xff1f8f },
      { r: 1.12, tube: 0.018, y: 0.195, color: 0xffd426 },
    ];
    this.pedestalRings = [];
    for (const spec of ringSpecs) {
      const ringGeo = new THREE.TorusGeometry(spec.r, spec.tube, 10, 64);
      ringGeo.rotateX(Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: spec.color });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = spec.y;
      pedestalGroup.add(ring);
      this.pedestalRings.push(ring);
    }
    scene.add(pedestalGroup);

    // Ambient Rising Neon Embers around Pedestal
    const sparkCount = 46;
    const sparkPositions = new Float32Array(sparkCount * 3);
    const sparkColors = new Float32Array(sparkCount * 3);
    const palette = [
      new THREE.Color(0x00f0ff),
      new THREE.Color(0xff6a00),
      new THREE.Color(0xffd426),
      new THREE.Color(0xff1f8f),
    ];
    for (let i = 0; i < sparkCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.25 + Math.random() * 1.4;
      sparkPositions[i * 3] = Math.cos(angle) * radius;
      sparkPositions[i * 3 + 1] = Math.random() * 2.9;
      sparkPositions[i * 3 + 2] = Math.sin(angle) * radius;
      const c = palette[i % palette.length];
      sparkColors[i * 3] = c.r;
      sparkColors[i * 3 + 1] = c.g;
      sparkColors[i * 3 + 2] = c.b;
    }
    this.sparkBasePositions = new Float32Array(sparkPositions);
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
    sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.065,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    scene.add(this.sparkPoints);

    // Turntable Root Group holding Pegman + Traffic-Sign Surfboard
    const turntableGroup = new THREE.Group();
    turntableGroup.position.y = 0.06;
    turntableGroup.rotation.y = this.orbitYaw;
    scene.add(turntableGroup);
    this.turntableGroup = turntableGroup;

    // Responsive ResizeObserver
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.canvasHost);
    }

    requestAnimationFrame(() => this.handleResize());
    this.lastFrameTime = performance.now();
    this.animate(this.lastFrameTime);
  }

  private handleResize(): void {
    if (!this.renderer || !this.camera || !this.canvasHost) return;
    const width = Math.max(120, this.canvasHost.clientWidth);
    const height = Math.max(140, this.canvasHost.clientHeight);
    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.position.set(0, 1.75, aspect > 1.35 ? 4.55 : 5.05);
    this.camera.lookAt(0, 1.12, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
  }

  private rebuildPegmanRig(equipped: EquippedGear): void {
    if (!this.turntableGroup) return;
    if (this.pegmanRig) {
      this.turntableGroup.remove(this.pegmanRig.group);
      this.pegmanRig.dispose();
      this.pegmanRig = null;
    }
    const resolved = resolveEquippedGear(equipped);
    this.pegmanRig = createPegmanRig(resolved);
    this.turntableGroup.add(this.pegmanRig.group);
  }

  private setSprintMode(enabled: boolean): void {
    this.sprintMode = enabled;
    this.sprintBtnEl?.classList.toggle('active', enabled);
  }

  private triggerPreviewEmote(emote: PreviewEmoteKey): void {
    audioEngine.unlock();

    if (emote === 'sprint') {
      const nextSprint = !this.sprintMode;
      this.activePreview = null;
      this.setSprintMode(nextSprint);
      if (nextSprint) {
        audioEngine.playJump();
        this.emoteStatusEl.textContent = '👟 ON-FOOT SPRINT PREVIEW!';
        this.emoteStatusEl.classList.remove('hidden');
      } else {
        audioEngine.playBoardDeploy();
        this.emoteStatusEl.classList.add('hidden');
      }
      return;
    }

    // Any other emote or pose restores the Traffic-Sign Surfboard
    if (this.sprintMode) {
      this.setSprintMode(false);
    }

    const list = PREVIEW_CYCLES[emote];
    const idx = this.previewCycleIndex[emote] % list.length;
    this.previewCycleIndex[emote] = idx + 1;
    const spec = list[idx];

    const labelMap: Record<Exclude<PreviewEmoteKey, 'sprint'>, string> = {
      flip: '🔥 AIR FLIP PREVIEW!',
      twirl: '🌪️ 720 TWIRL PREVIEW!',
      dance: '💃 DANCE EMOTE PREVIEW!',
      taunt: '😎 TAUNT EMOTE PREVIEW!',
      win: '🏆 VICTORY POSE!',
    };

    this.activePreview = {
      spec,
      elapsed: 0,
      label: labelMap[emote],
    };

    if (emote === 'taunt') {
      audioEngine.playTaunt();
    } else if (emote === 'win') {
      audioEngine.playWinFanfare();
    } else if (emote === 'flip') {
      audioEngine.playTrick(3);
    } else if (emote === 'twirl') {
      audioEngine.playTrick(4);
    } else {
      audioEngine.playTrick(2);
    }

    this.emoteStatusEl.textContent = labelMap[emote];
    this.emoteStatusEl.classList.remove('hidden');
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.orbitYaw += dx * 0.011;
    this.orbitVelocity = dx * 0.008;
  }

  private onPointerUp(): void {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.canvasHost.classList.remove('dragging');
  }

  private animate = (now: number): void => {
    this.rafId = window.requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.elapsedTime += dt;

    if (this.turntableGroup) {
      if (!this.isDragging) {
        this.orbitYaw += dt * 0.42 + this.orbitVelocity;
        this.orbitVelocity *= Math.pow(0.08, dt);
      }
      this.turntableGroup.rotation.y = this.orbitYaw;
    }

    // Update Pegman Rig + Flaming Hair + Preview Emote / On-Foot Sprint
    if (this.pegmanRig) {
      let animType: TrickAnimType | 'run' | 'surf' | 'win_dance' = 'surf';
      let animProgress = 0;
      let airborne = false;
      let flameBoost = 0.35;
      let hopY = 0.06;
      let boardVisible = true;

      if (this.activePreview) {
        this.activePreview.elapsed += dt;
        const p = Math.min(1, this.activePreview.elapsed / this.activePreview.spec.duration);
        animType = this.activePreview.spec.animType;
        animProgress = p;
        airborne = this.activePreview.spec.isAir;
        boardVisible = this.activePreview.spec.boardVisible;
        flameBoost = 0.95;
        hopY = 0.06 + Math.sin(p * Math.PI) * this.activePreview.spec.hopHeight;

        if (this.activePreview.elapsed >= this.activePreview.spec.duration) {
          this.activePreview = null;
          this.emoteStatusEl.classList.add('hidden');
        }
      } else if (this.sprintMode) {
        // Sprinting on foot right on the turntable (surfboard hidden)
        animType = 'run';
        boardVisible = false;
        flameBoost = 0.72;
        hopY = 0.02;
      } else {
        // Gentle levitating hover idle on pedestal
        hopY = 0.06 + Math.sin(this.elapsedTime * 2.4) * 0.045;
      }

      if (this.turntableGroup) {
        this.turntableGroup.position.y = hopY;
      }

      this.pegmanRig.boardGroup.visible = boardVisible;

      const animState = {
        dt,
        time: this.elapsedTime,
        speedRatio: this.sprintMode || this.activePreview ? 0.92 : 0.08,
        leanX: this.sprintMode
          ? Math.sin(this.elapsedTime * 3.0) * 0.08
          : Math.sin(this.elapsedTime * 1.4) * 0.04,
        airborne,
        animType,
        animProgress,
        flameBoost,
        isWinning: animType === 'win_dance',
        boardVisible,
      } as Parameters<PegmanRig['update']>[0];

      this.pegmanRig.update(animState);
    }

    // Pulse pedestal neon rings subtly
    for (let i = 0; i < this.pedestalRings.length; i++) {
      const ring = this.pedestalRings[i];
      const scale = 1 + Math.sin(this.elapsedTime * 2.5 + i * 1.4) * 0.014;
      ring.scale.set(scale, scale, 1);
    }

    // Gently float neon embers upward
    if (this.sparkPoints && this.sparkBasePositions) {
      const posAttr = this.sparkPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = this.sparkBasePositions[i * 3];
        const by = this.sparkBasePositions[i * 3 + 1];
        const bz = this.sparkBasePositions[i * 3 + 2];
        const y = (by + this.elapsedTime * (0.35 + (i % 4) * 0.08)) % 3.1;
        const wobble = Math.sin(this.elapsedTime * 1.8 + i) * 0.08;
        posAttr.setXYZ(i, bx + wobble, y, bz - wobble);
      }
      posAttr.needsUpdate = true;
    }

    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private syncFromStore(state: PlayerSaveData, forceRigRebuild: boolean): void {
    const sig = JSON.stringify(state.equipped);
    if (forceRigRebuild || sig !== this.lastEquippedSignature) {
      this.lastEquippedSignature = sig;
      this.rebuildPegmanRig(state.equipped);
    }
    this.renderLoadoutSummary(state);
    this.renderCatalogGrid(state);
  }

  private renderLoadoutSummary(state: PlayerSaveData): void {
    const resolved = resolveEquippedGear(state.equipped);
    const s = resolved.board.stats;

    this.loadoutPillEl.innerHTML = `
      <div class="workshop-loadout-title">${escapeHtml(resolved.board.name)}</div>
      <div class="workshop-loadout-sub">
        ${resolved.hair.isFlaming ? '🔥' : '✨'} ${escapeHtml(resolved.hair.name)} • 🧥 ${escapeHtml(resolved.jacket.name)}
      </div>
    `;

    this.boardStatsStripEl.innerHTML = `
      <div class="workshop-summary-meta">
        <span class="workshop-summary-tag">🕶️ ${escapeHtml(resolved.shades.name)}</span>
        <span class="workshop-summary-tag">🎨 ${escapeHtml(resolved.body.name)}</span>
      </div>
      <div class="workshop-mini-stats">
        ${this.renderMiniStat('SPD', s.speed)}
        ${this.renderMiniStat('AIR', s.air)}
        ${this.renderMiniStat('MAG', s.magnet)}
        ${this.renderMiniStat('TRK', s.trickBonus)}
      </div>
    `;
  }

  private renderMiniStat(label: string, val: number): string {
    const pct = Math.min(100, Math.max(10, val * 10));
    return `
      <div class="workshop-mini-stat">
        <span class="mono">${label}</span>
        <div class="gear-stat-track"><div class="gear-stat-fill" style="width:${pct}%"></div></div>
        <span class="mono">${val}</span>
      </div>
    `;
  }

  private renderCategoryTabs(): void {
    this.catTabsEl.innerHTML = CATEGORY_TABS.map(
      (tab) => `
        <button
          type="button"
          class="workshop-cat-btn ${tab.id === this.activeCategory ? 'active' : ''}"
          data-cat="${tab.id}"
        >
          ${tab.label} <span class="mono">(${tab.count})</span>
        </button>
      `,
    ).join('');
  }

  private renderCatalogGrid(state: PlayerSaveData): void {
    switch (this.activeCategory) {
      case 'board':
        this.gearGridEl.innerHTML = TRAFFIC_SIGN_BOARDS.map((b) => this.renderBoardCard(b, state)).join('');
        break;
      case 'hair':
        this.gearGridEl.innerHTML = HAIR_STYLES.map((h) => this.renderHairCard(h, state)).join('');
        break;
      case 'crew':
        this.gearGridEl.innerHTML = CREW_PRESETS.map((c) => this.renderCrewCard(c, state)).join('');
        break;
      case 'shades':
        this.gearGridEl.innerHTML = SHADES.map((s) => this.renderShadeCard(s, state)).join('');
        break;
      case 'jacket':
        this.gearGridEl.innerHTML = JACKETS.map((j) => this.renderJacketCard(j, state)).join('');
        break;
      case 'body':
        this.gearGridEl.innerHTML = BODY_COLORS.map((b) => this.renderBodyCard(b, state)).join('');
        break;
    }
  }

  private renderActionButton(
    category: GearCategory,
    id: string,
    price: number,
    owned: boolean,
    equipped: boolean,
    cash: number,
  ): string {
    if (equipped) {
      return `<button type="button" class="gear-action-pill equipped" data-action="equip" data-cat="${category}" data-id="${escapeHtml(id)}">✓ EQUIPPED</button>`;
    }
    if (owned) {
      return `<button type="button" class="gear-action-pill equip" data-action="equip" data-cat="${category}" data-id="${escapeHtml(id)}">EQUIP</button>`;
    }
    const canAfford = cash >= price;
    return `<button type="button" class="gear-action-pill buy" data-action="buy" data-cat="${category}" data-id="${escapeHtml(id)}" data-price="${price}" ${canAfford ? '' : 'disabled'}>BUY $${price.toLocaleString()}</button>`;
  }

  private renderStatBar(label: string, value: number): string {
    return `
      <div class="gear-stat-row">
        <span>${label}</span>
        <div class="gear-stat-track"><div class="gear-stat-fill" style="width:${value * 10}%"></div></div>
        <span>${value}</span>
      </div>
    `;
  }

  private renderBoardCard(board: TrafficSignBoard, state: PlayerSaveData): string {
    const owned = state.ownedBoards.includes(board.id);
    const equipped = state.equipped.boardId === board.id;
    const shortMain = board.mainText.length > 7 ? board.mainText.slice(0, 6) : board.mainText;
    const countryFlag = board.country === 'MEXICO' ? '🇲🇽 MX' : board.country === 'BORDER' ? '🇺🇸⇄🇲🇽' : '🇺🇸 USA';

    return `
      <article class="gear-card rarity-${board.rarity} ${equipped ? 'equipped' : ''}">
        <div class="gear-card-top">
          <div class="gear-swatch" style="${getSignSwatchStyle(board)}">
            <span style="${board.shape === 'diamond' ? 'transform:rotate(-45deg);display:inline-block;' : ''}font-size:0.62rem;text-align:center;line-height:1.05;padding:0 2px;">${escapeHtml(shortMain)}</span>
          </div>
          <div class="gear-title-wrap">
            <div class="gear-badge-row">
              <span class="gear-rarity-pill rarity-${board.rarity}">${board.rarity}</span>
              <span class="gear-country-pill">${countryFlag}</span>
            </div>
            <div class="gear-name">${escapeHtml(board.name)}</div>
            <div class="gear-sub">${escapeHtml(board.subtitle)}</div>
          </div>
        </div>
        <div class="gear-stats">
          ${this.renderStatBar('SPD', board.stats.speed)}
          ${this.renderStatBar('AIR', board.stats.air)}
          ${this.renderStatBar('MAG', board.stats.magnet)}
          ${this.renderStatBar('TRK', board.stats.trickBonus)}
        </div>
        <div class="gear-card-footer">
          ${this.renderActionButton('board', board.id, board.price, owned, equipped, state.cash)}
        </div>
      </article>
    `;
  }

  private renderHairCard(hair: HairStyleItem, state: PlayerSaveData): string {
    const owned = state.ownedHairs.includes(hair.id);
    const equipped = state.equipped.hairId === hair.id;
    const bg =
      hair.isFlaming && hair.flamePalette
        ? `radial-gradient(circle at 50% 75%, ${hair.flamePalette[0]} 0%, ${hair.flamePalette[1]} 48%, ${hair.flamePalette[2]} 100%)`
        : `radial-gradient(circle at 35% 30%, #ffffff55 0%, ${hair.solidColor || '#00f0ff'} 65%, #070b18 100%)`;
    const glow = hair.flamePalette ? hair.flamePalette[1] : hair.solidColor || '#00f0ff';

    return `
      <article class="gear-card ${hair.isFlaming ? 'rarity-EPIC' : ''} ${equipped ? 'equipped' : ''}">
        <div class="gear-card-top">
          <div class="gear-swatch" style="background:${bg};box-shadow:0 0 14px ${glow}99;font-size:1.25rem;">
            ${hair.isFlaming ? '🔥' : hair.shape === 'halo' ? '👑' : '⚡'}
          </div>
          <div class="gear-title-wrap">
            <div class="gear-badge-row">
              ${hair.isFlaming ? '<span class="flaming-badge">🔥 FLAMING</span>' : '<span class="gear-country-pill">SCULPTED</span>'}
            </div>
            <div class="gear-name">${escapeHtml(hair.name)}</div>
            <div class="gear-sub">${escapeHtml(hair.subtitle)}</div>
          </div>
        </div>
        <div class="gear-card-footer">
          ${this.renderActionButton('hair', hair.id, hair.price, owned, equipped, state.cash)}
        </div>
      </article>
    `;
  }

  private renderCrewCard(crew: CrewPreset, state: PlayerSaveData): string {
    const owned = state.ownedCrews.includes(crew.id);
    const equipped = state.equipped.crewId === crew.id;
    const resolved = resolveEquippedGear(crew.equipped);

    return `
      <article class="gear-card rarity-LEGENDARY ${equipped ? 'equipped' : ''}">
        <div class="gear-card-top">
          <div class="gear-swatch" style="background:linear-gradient(135deg, ${resolved.body.color} 0%, ${resolved.jacket.primaryColor} 55%, ${resolved.board.bgColor} 100%);box-shadow:0 0 14px ${resolved.board.neonGlow}88;font-size:1.25rem;">
            ${resolved.hair.isFlaming ? '🔥' : '⚡'}
          </div>
          <div class="gear-title-wrap">
            <div class="gear-badge-row">
              <span class="flaming-badge">FULL PRESET KIT</span>
            </div>
            <div class="gear-name">${escapeHtml(crew.name)}</div>
            <div class="gear-sub">${escapeHtml(crew.title)}</div>
          </div>
        </div>
        <div class="gear-crew-bio">${escapeHtml(crew.bio)}</div>
        <div class="gear-crew-tagline mono">“${escapeHtml(crew.tagline)}”</div>
        <div class="gear-card-footer">
          ${this.renderActionButton('crew', crew.id, crew.price, owned, equipped, state.cash)}
        </div>
      </article>
    `;
  }

  private renderShadeCard(shade: ShadeItem, state: PlayerSaveData): string {
    const owned = state.ownedShades.includes(shade.id);
    const equipped = state.equipped.shadesId === shade.id;
    const isNone = shade.style === 'none';

    return `
      <article class="gear-card ${equipped ? 'equipped' : ''}">
        <div class="gear-card-top">
          <div class="gear-swatch" style="background:${isNone ? 'rgba(255,255,255,0.06)' : `linear-gradient(135deg, ${shade.lensColor} 0%, ${shade.glowColor} 100%)`};border-color:${isNone ? 'rgba(255,255,255,0.22)' : shade.frameColor};box-shadow:0 0 12px ${shade.glowColor}66;font-size:1.2rem;">
            ${isNone ? '✕' : '🕶️'}
          </div>
          <div class="gear-title-wrap">
            <div class="gear-name">${escapeHtml(shade.name)}</div>
            <div class="gear-sub">Style: ${escapeHtml(shade.style.toUpperCase())}</div>
          </div>
        </div>
        <div class="gear-card-footer">
          ${this.renderActionButton('shades', shade.id, shade.price, owned, equipped, state.cash)}
        </div>
      </article>
    `;
  }

  private renderJacketCard(jacket: JacketItem, state: PlayerSaveData): string {
    const owned = state.ownedJackets.includes(jacket.id);
    const equipped = state.equipped.jacketId === jacket.id;

    return `
      <article class="gear-card ${equipped ? 'equipped' : ''}">
        <div class="gear-card-top">
          <div class="gear-swatch" style="background:linear-gradient(135deg, ${jacket.primaryColor} 0%, ${jacket.secondaryColor} 100%);border-color:${jacket.trimGlow};box-shadow:0 0 12px ${jacket.trimGlow}77;font-size:1.15rem;">
            🧥
          </div>
          <div class="gear-title-wrap">
            <div class="gear-name">${escapeHtml(jacket.name)}</div>
            <div class="gear-sub">Cut: ${escapeHtml(jacket.style.toUpperCase())}</div>
          </div>
        </div>
        <div class="gear-card-footer">
          ${this.renderActionButton('jacket', jacket.id, jacket.price, owned, equipped, state.cash)}
        </div>
      </article>
    `;
  }

  private renderBodyCard(body: BodyColorItem, state: PlayerSaveData): string {
    const owned = state.ownedBodies.includes(body.id);
    const equipped = state.equipped.bodyColorId === body.id;

    return `
      <article class="gear-card ${equipped ? 'equipped' : ''}">
        <div class="gear-card-top">
          <div class="gear-swatch" style="border-radius:50%;background:radial-gradient(circle at 30% 30%, #ffffffbb 0%, ${body.color} 45%, ${body.emissive} 100%);box-shadow:0 0 14px ${body.color}88;">
          </div>
          <div class="gear-title-wrap">
            <div class="gear-name">${escapeHtml(body.name)}</div>
            <div class="gear-sub">Finish: ${body.metalness >= 0.7 ? 'Chrome Metallic' : 'Glossy Neon'}</div>
          </div>
        </div>
        <div class="gear-card-footer">
          ${this.renderActionButton('body', body.id, body.price, owned, equipped, state.cash)}
        </div>
      </article>
    `;
  }

  private handleGearGridClick(e: MouseEvent): void {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
    if (!btn || btn.disabled) return;

    audioEngine.unlock();
    const action = btn.dataset.action;
    const cat = btn.dataset.cat as GearCategory;
    const id = btn.dataset.id ?? '';
    const price = Number(btn.dataset.price ?? 0);

    if (action === 'buy') {
      const ok = gameStore.buyItem(cat, id, price);
      if (ok) {
        audioEngine.playPurchase();
        this.triggerPreviewEmote(cat === 'board' ? 'flip' : cat === 'crew' ? 'win' : 'taunt');
      }
    } else if (action === 'equip') {
      const ok = cat === 'crew' ? gameStore.equipCrew(id) : gameStore.equipItem(cat, id);
      if (ok) {
        audioEngine.playUiClick();
        if (this.sprintMode && (cat === 'board' || cat === 'crew')) {
          this.setSprintMode(false);
          this.emoteStatusEl.classList.add('hidden');
        }
      }
    }
  }

  public dispose(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.unsubscribeStore) {
      this.unsubscribeStore();
      this.unsubscribeStore = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerUp);

    if (this.pegmanRig) {
      this.pegmanRig.dispose();
      this.pegmanRig = null;
    }
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      this.scene = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.container.innerHTML = '';
  }
}
