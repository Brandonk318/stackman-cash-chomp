import type { LandmarkStyle, RaceCategoryId, RouteStop, StopRecord, TourBoard } from '../types';
import {
  RACE_CATEGORIES,
  getCategoryById,
  getRaceForStopAndCategory,
  getRacesForCategory,
  getRacesForStop,
  isApexHub,
  makeRaceId,
} from '../data/raceCatalog';

export interface WorldMapState {
  stops: RouteStop[];
  tours: TourBoard[];
  records: Record<string, StopRecord>;
  currentStopId: string;
  activeTourId: string;
  activeCategoryId: RaceCategoryId;
  freeRoamAllStates: boolean;
}

export interface WorldMapCallbacks {
  onSelectStop: (stopId: string) => void;
  onLaunchStop: (raceId: string) => void;
  onSelectTour: (tourId: string) => void;
  onSelectCategory: (categoryId: RaceCategoryId) => void;
  onToggleFreeRoam: (enabled: boolean) => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAP_W = 1000;
const MAP_H = 700;

/** Classic yellow Pegman icon with a mini neon flame crest */
function createPegmanSvgMarkup(size = 38): string {
  return `
    <svg viewBox="0 0 48 56" width="${size}" height="${Math.round(size * 1.16)}" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="pegFlameGrad" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#ff6a00"/>
          <stop offset="55%" stop-color="#ffd426"/>
          <stop offset="100%" stop-color="#fff6b8"/>
        </linearGradient>
        <linearGradient id="pegBodyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffe761"/>
          <stop offset="100%" stop-color="#ffb800"/>
        </linearGradient>
      </defs>
      <!-- Mini Flaming Hair Crest -->
      <path d="M18 11 C17 5 21 2 24 1 C25 5 27 3 29 4 C31 7 31 10 29 12 Z" fill="url(#pegFlameGrad)"/>
      <!-- Head -->
      <circle cx="24" cy="14.5" r="6.8" fill="url(#pegBodyGrad)" stroke="#fff4b0" stroke-width="1.4"/>
      <!-- Neon Shades -->
      <rect x="19.2" y="12.6" width="9.6" height="3.2" rx="1.4" fill="#070b18" stroke="#00f0ff" stroke-width="0.9"/>
      <!-- Torso & Arms -->
      <path d="M14 25.5 C14 22.8 17 21.5 24 21.5 C31 21.5 34 22.8 34 25.5 L35.5 34.5 C35.8 36.2 33.4 37 32.2 35.6 L30.2 31.8 L30 40.5 L18 40.5 L17.8 31.8 L15.8 35.6 C14.6 37 12.2 36.2 12.5 34.5 Z"
            fill="url(#pegBodyGrad)" stroke="#fff4b0" stroke-width="1.3" stroke-linejoin="round"/>
      <!-- Legs -->
      <rect x="18.2" y="39.5" width="4.8" height="12.5" rx="2.4" fill="url(#pegBodyGrad)" stroke="#fff4b0" stroke-width="1.1"/>
      <rect x="25" y="39.5" width="4.8" height="12.5" rx="2.4" fill="url(#pegBodyGrad)" stroke="#fff4b0" stroke-width="1.1"/>
    </svg>
  `;
}

/** Authentic Highway Shield SVG for preview cards */
function createHighwayShieldSvg(highway: string, country: 'USA' | 'MEXICO'): string {
  const clean = highway.trim().toUpperCase();
  const shortLabel = clean.replace(/^INTERSTATE\s*/i, 'I-');

  if (country === 'MEXICO' || clean.startsWith('MEX')) {
    const num = clean.replace(/[^0-9A-Z-]/g, '').replace(/^MEX-?/, '');
    return `
      <svg viewBox="0 0 68 62" width="56" height="52" aria-label="${escapeHtml(highway)}">
        <path d="M10 6 H58 L62 18 L54 48 C48 56 34 59 34 59 C34 59 20 56 14 48 L6 18 Z"
              fill="#0a2e1f" stroke="#ffffff" stroke-width="3"/>
        <path d="M10 6 H58 L60.5 19 H7.5 Z" fill="#008c4f"/>
        <text x="34" y="15.5" fill="#ffffff" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="800" text-anchor="middle">MEXICO</text>
        <text x="34" y="40" fill="#ffd426" font-family="Chakra Petch, sans-serif" font-size="20" font-weight="700" text-anchor="middle">${escapeHtml(num || '15')}</text>
      </svg>
    `;
  }

  if (clean.includes('66') || clean.startsWith('US')) {
    const num = clean.replace(/[^0-9]/g, '') || '66';
    return `
      <svg viewBox="0 0 66 64" width="54" height="52" aria-label="${escapeHtml(highway)}">
        <path d="M11 6 H55 L60 15 C55 20 58 31 58 38 C58 50 45 57 33 60 C21 57 8 50 8 38 C8 31 11 20 6 15 Z"
              fill="#f8fbff" stroke="#0c1328" stroke-width="3.2"/>
        <path d="M12 10 H54" stroke="#0c1328" stroke-width="2"/>
        <text x="33" y="21" fill="#0c1328" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="800" text-anchor="middle">US ROUTE</text>
        <text x="33" y="45" fill="#0c1328" font-family="Chakra Petch, sans-serif" font-size="24" font-weight="700" text-anchor="middle">${escapeHtml(num)}</text>
      </svg>
    `;
  }

  // Classic Interstate Red/Blue Shield
  const num = shortLabel.replace(/^I-?/, '') || shortLabel;
  return `
    <svg viewBox="0 0 66 64" width="54" height="52" aria-label="${escapeHtml(highway)}">
      <path d="M8 14 C16 9 25 8 33 11 C41 8 50 9 58 14 C61 31 55 51 33 60 C11 51 5 31 8 14 Z"
            fill="#0b4bb3" stroke="#ffffff" stroke-width="3"/>
      <path d="M8.5 14.5 C16 9.5 25 8.5 33 11.5 C41 8.5 50 9.5 57.5 14.5 L58.3 22 H7.7 Z"
            fill="#d41e3a"/>
      <text x="33" y="19" fill="#ffffff" font-family="JetBrains Mono, monospace" font-size="7.5" font-weight="800" text-anchor="middle">INTERSTATE</text>
      <text x="33" y="44" fill="#ffffff" font-family="Chakra Petch, sans-serif" font-size="23" font-weight="700" text-anchor="middle">${escapeHtml(num)}</text>
    </svg>
  `;
}

/** Stylized Street View thematic SVG backdrop inside the Preview Card */
function createStreetViewBackdrop(stop: RouteStop): string {
  const { skyTop, skyHorizon, neonPrimary, neonSecondary, landmarkStyle } = stop.theme;
  const skyline = getLandmarkPath(landmarkStyle);

  return `
    <svg class="sv-hero-art" viewBox="0 0 380 140" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="svSky_${stop.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${skyTop}"/>
          <stop offset="68%" stop-color="${skyHorizon}"/>
          <stop offset="100%" stop-color="#080d1e"/>
        </linearGradient>
        <linearGradient id="svSun_${stop.id}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffd426"/>
          <stop offset="100%" stop-color="${neonSecondary}"/>
        </linearGradient>
      </defs>
      <rect width="380" height="140" fill="url(#svSky_${stop.id})"/>
      <!-- Outrun Sun -->
      <circle cx="268" cy="64" r="36" fill="url(#svSun_${stop.id})" opacity="0.72"/>
      <rect x="225" y="64" width="86" height="3" fill="${skyHorizon}" opacity="0.7"/>
      <rect x="225" y="72" width="86" height="4" fill="${skyHorizon}" opacity="0.8"/>
      <rect x="225" y="81" width="86" height="5" fill="${skyHorizon}" opacity="0.85"/>
      <!-- Landmark Skyline Silhouette -->
      <path d="${skyline}" fill="rgba(7, 11, 24, 0.85)" stroke="${neonPrimary}" stroke-width="1.4"/>
      <!-- Perspective Neon Highway -->
      <polygon points="120,140 176,94 204,94 260,140" fill="rgba(6, 10, 22, 0.92)" stroke="${neonPrimary}" stroke-width="1.5"/>
      <line x1="190" y1="95" x2="190" y2="140" stroke="#ffd426" stroke-width="2" stroke-dasharray="6 5"/>
      <line x1="0" y1="94" x2="380" y2="94" stroke="${neonSecondary}" stroke-width="1.2" opacity="0.7"/>
    </svg>
  `;
}

function getLandmarkPath(style: LandmarkStyle): string {
  switch (style) {
    case 'skyscrapers':
      return 'M0,95 L22,95 L22,52 L44,52 L44,95 L56,95 L56,34 L82,34 L82,95 L98,95 L98,60 L122,60 L122,95 L245,95 L245,44 L274,44 L274,95 L292,95 L292,26 L318,26 L318,95 L338,95 L338,56 L364,56 L364,95 L380,95 L380,140 L0,140 Z';
    case 'desert_mesa':
    case 'canyon':
      return 'M0,95 L24,95 L42,58 L108,58 L126,95 L228,95 L246,64 L298,64 L314,50 L356,50 L372,95 L380,95 L380,140 L0,140 Z';
    case 'palm_beach':
      return 'M0,95 Q45,86 92,95 L112,95 L118,52 L100,48 L120,44 L138,52 L124,54 L126,95 L268,95 L276,46 L256,42 L280,38 L302,48 L284,50 L286,95 L380,95 L380,140 L0,140 Z';
    case 'pine_mountains':
    case 'snow_peaks':
      return 'M0,95 L42,46 L86,84 L128,36 L172,95 L224,95 L272,30 L318,74 L352,44 L380,95 L380,140 L0,140 Z';
    case 'neon_bridge':
      return 'M0,95 L55,95 L55,34 L67,34 L67,95 M67,44 Q190,88 312,44 M312,95 L312,34 L324,34 L324,95 L380,95 L380,140 L0,140 Z';
    case 'aztec_plaza':
      return 'M0,95 L32,95 L32,80 L48,80 L48,66 L64,66 L64,52 L106,52 L106,66 L122,66 L122,80 L138,80 L138,95 L248,95 L248,76 L266,76 L266,58 L314,58 L314,76 L332,76 L332,95 L380,95 L380,140 L0,140 Z';
    case 'bayou':
      return 'M0,95 Q38,76 74,95 Q106,62 142,95 L244,95 Q282,66 322,95 Q352,78 380,95 L380,140 L0,140 Z';
    case 'volcano_island':
      return 'M0,95 L42,95 L98,38 L126,38 L168,95 L224,95 L278,30 L308,30 L362,95 L380,95 L380,140 L0,140 Z';
    case 'red_rock_arches':
      return 'M0,95 L36,95 L48,54 Q88,36 128,54 L140,95 L234,95 L248,48 Q292,28 336,48 L350,95 L380,95 L380,140 L0,140 Z';
    case 'historic_monument':
      return 'M0,95 L48,95 L58,28 L68,95 L96,95 L96,62 L138,62 L138,95 L248,95 L248,66 Q290,34 332,66 L332,95 L380,95 L380,140 L0,140 Z';
    case 'coastal_lighthouse':
      return 'M0,95 L54,95 L60,40 L74,40 L80,95 L126,95 L146,78 L164,95 L268,95 L286,34 L300,34 L310,95 L380,95 L380,140 L0,140 Z';
    default:
      return 'M0,95 L52,82 L104,92 L152,78 L228,95 L286,74 L336,88 L380,76 L380,140 L0,140 Z';
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`;
}

/**
 * Standalone or instance helper for the thrilling 650ms Street View Zoom-In Transition!
 */
export function playStreetViewSwoop(stop: RouteStop, onComplete: () => void): void {
  const existing = document.querySelector('.streetview-swoop-overlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.className = 'streetview-swoop-overlay';
  overlay.innerHTML = `
    <div class="swoop-reticle">
      <div class="swoop-ring"></div>
      <div class="swoop-ring ring-2"></div>
      <div class="swoop-ring ring-3"></div>
      ${createPegmanSvgMarkup(76)}
    </div>
    <div class="swoop-banner">
      <div class="swoop-banner-kicker">STREET VIEW DEPLOYMENT • ${escapeHtml(stop.highway)}</div>
      <div class="swoop-banner-title">DROPPING STACKMAN ON ${escapeHtml(stop.highway)} • ${escapeHtml(stop.city.toUpperCase())}, ${escapeHtml(stop.code)}...</div>
    </div>
  `;

  document.body.appendChild(overlay);

  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    overlay.remove();
    onComplete();
  };

  window.setTimeout(done, 650);
}

/**
 * Interactive Stylized Neon Google Maps USA (All 50 States) + Mexico Map View
 */
export class WorldMapView {
  private container: HTMLElement;
  private state: WorldMapState;
  private callbacks: WorldMapCallbacks;

  // Root DOM elements
  private rootEl!: HTMLDivElement;
  private viewportEl!: HTMLDivElement;
  private svgEl!: SVGSVGElement;
  private worldGroup!: SVGGElement;
  private edgesLayer!: SVGGElement;
  private tourLayer!: SVGGElement;
  private shieldsLayer!: SVGGElement;
  private pinsLayer!: SVGGElement;
  private fxLayer!: SVGGElement;
  private tooltipEl!: HTMLDivElement;
  private gpsReadoutEl!: HTMLSpanElement;

  // Search & Tour Panel Elements
  private searchInput!: HTMLInputElement;
  private searchClearBtn!: HTMLButtonElement;
  private searchResultsEl!: HTMLDivElement;
  private tourCardEl!: HTMLDivElement;
  private tourCollapseBtn!: HTMLButtonElement;
  private tourCardCollapsed = false;
  private categoryPillsEl!: HTMLDivElement;
  private tourPillsEl!: HTMLDivElement;
  private tourStripEl!: HTMLDivElement;
  private tourProgressLabel!: HTMLSpanElement;
  private freeRoamBtn!: HTMLButtonElement;

  // Street View Card
  private cardEl!: HTMLElement;
  private cardOpen = true;

  // Pan & Zoom Camera Transform (in SVG coordinate space)
  private zoom = 1.02;
  private panX = 0;
  private panY = 0;
  private isPanning = false;
  private panStartClientX = 0;
  private panStartClientY = 0;
  private panOriginX = 0;
  private panOriginY = 0;

  // Draggable Pegman State
  private pegmanDockEl!: HTMLDivElement;
  private isDraggingPegman = false;
  private dragGhostEl: HTMLDivElement | null = null;
  private dragHoverStopId: string | null = null;

  // Lookup cache
  private stopMap = new Map<string, RouteStop>();
  private pinElements = new Map<string, SVGGElement>();

  // Bound global listeners for cleanup
  private boundWindowPointerMove: (e: PointerEvent) => void;
  private boundWindowPointerUp: (e: PointerEvent) => void;
  private boundDocClick: (e: MouseEvent) => void;

  constructor(
    container: HTMLElement,
    initialState: WorldMapState,
    callbacks: WorldMapCallbacks,
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.callbacks = callbacks;

    this.boundWindowPointerMove = this.onWindowPointerMove.bind(this);
    this.boundWindowPointerUp = this.onWindowPointerUp.bind(this);
    this.boundDocClick = this.onDocumentClick.bind(this);

    this.rebuildStopMap();
    this.buildDom();
    this.renderAll();

    window.addEventListener('pointermove', this.boundWindowPointerMove);
    window.addEventListener('pointerup', this.boundWindowPointerUp);
    document.addEventListener('click', this.boundDocClick);
  }

  /** Update map state cleanly without recreating DOM */
  public update(partial: Partial<WorldMapState>): void {
    const prevTour = this.state.activeTourId;
    this.state = { ...this.state, ...partial };
    this.rebuildStopMap();
    this.renderAll();
    if (partial.activeTourId && partial.activeTourId !== prevTour) {
      this.fitActiveTour();
    }
  }

  /** Programmatically select a stop and optionally center/open preview card */
  public selectStop(stopId: string, centerMap = false): void {
    if (!this.stopMap.has(stopId)) return;
    this.state.currentStopId = stopId;
    this.cardOpen = true;
    this.renderPins();
    this.renderTourStrip();
    this.renderStreetViewCard();
    if (centerMap) {
      this.focusOnStop(stopId, Math.max(this.zoom, 1.35));
    }
  }

  /** Smoothly center camera on a stop */
  public focusOnStop(stopId: string, targetZoom = 1.45): void {
    const stop = this.stopMap.get(stopId);
    if (!stop) return;
    this.zoom = this.clamp(targetZoom, 0.78, 3.2);
    // Offset slightly left when Street View card is open so pin isn't covered
    const visualOffsetX = this.cardOpen ? -120 : 0;
    this.panX = MAP_W * 0.5 + visualOffsetX - stop.mapPos.x * this.zoom;
    this.panY = MAP_H * 0.5 - stop.mapPos.y * this.zoom;
    this.clampPan();
    this.applyTransform();
  }

  /** Trigger the 650ms Street View Zoom-In Transition */
  public playStreetViewSwoop(stop: RouteStop, onComplete: () => void): void {
    this.focusOnStop(stop.id, 2.2);
    this.spawnDropRipple(stop.mapPos.x, stop.mapPos.y);
    playStreetViewSwoop(stop, onComplete);
  }

  /** Clean up listeners when unmounting */
  public destroy(): void {
    window.removeEventListener('pointermove', this.boundWindowPointerMove);
    window.removeEventListener('pointerup', this.boundWindowPointerUp);
    document.removeEventListener('click', this.boundDocClick);
    if (this.dragGhostEl) {
      this.dragGhostEl.remove();
      this.dragGhostEl = null;
    }
    this.container.innerHTML = '';
  }

  private rebuildStopMap(): void {
    this.stopMap.clear();
    for (const s of this.state.stops) {
      this.stopMap.set(s.id, s);
    }
  }

  private getActiveTour(): TourBoard | undefined {
    return (
      this.state.tours.find((t) => t.id === this.state.activeTourId) ??
      this.state.tours[0]
    );
  }

  private resolveActiveRace(baseStop: RouteStop): RouteStop {
    return (
      getRaceForStopAndCategory(baseStop.id, this.state.activeCategoryId) ??
      getRaceForStopAndCategory(baseStop.id, 'sunset_cruiser') ??
      baseStop
    );
  }

  private getStopRecordForActiveCategory(baseStopId: string): StopRecord | undefined {
    const raceId = makeRaceId(baseStopId, this.state.activeCategoryId);
    return this.state.records[raceId];
  }

  private getNextTourStopId(): string | null {
    const tour = this.getActiveTour();
    if (!tour) return null;
    for (const id of tour.stopIds) {
      if (!this.getStopRecordForActiveCategory(id)?.completed) return id;
    }
    return tour.stopIds[tour.stopIds.length - 1] ?? null;
  }

  private isStopUnlocked(stop: RouteStop): boolean {
    if (this.state.freeRoamAllStates) return true;
    if (this.getStopRecordForActiveCategory(stop.id)?.completed) return true;
    if (this.state.records[stop.id]?.completed) return true;
    if (stop.id === this.state.currentStopId) return true;

    const activeTour = this.getActiveTour();
    if (activeTour) {
      const idx = activeTour.stopIds.indexOf(stop.id);
      if (idx === 0) return true;
      if (idx > 0 && this.getStopRecordForActiveCategory(activeTour.stopIds[idx - 1])?.completed) {
        return true;
      }
    }

    for (const neighborId of stop.neighbors) {
      if (
        this.getStopRecordForActiveCategory(neighborId)?.completed ||
        this.state.records[neighborId]?.completed
      ) {
        return true;
      }
    }

    // Always keep first tourOrder stop unlocked as starter
    if (stop.tourOrder <= 1) return true;
    return false;
  }

  // =========================================================================
  // DOM & SVG Construction
  // =========================================================================

  private buildDom(): void {
    this.container.innerHTML = '';

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'world-map-root card-open';
    this.container.appendChild(this.rootEl);

    // 1. SVG Map Viewport
    this.viewportEl = document.createElement('div');
    this.viewportEl.className = 'map-viewport';
    this.rootEl.appendChild(this.viewportEl);

    this.buildSvgMap();

    // 2. Floating Hover Tooltip
    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'map-tooltip hidden';
    this.rootEl.appendChild(this.tooltipEl);

    // 3. Top-Left Google Maps Search & Tour Race Board Switcher
    this.buildSearchAndTourPanel();

    // 4. Bottom-Left Highway Legend
    this.buildLegend();

    // 5. Bottom-Right Zoom Controls & Draggable Yellow Pegman Dock
    this.buildControlsAndPegmanDock();

    // 6. Slide-In Google Maps Street View Preview Card
    this.cardEl = document.createElement('aside');
    this.cardEl.className = 'streetview-card open';
    this.rootEl.appendChild(this.cardEl);

    this.bindViewportEvents();
    this.resetCamera();
  }

  private buildSvgMap(): void {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'map-svg');
    svg.setAttribute('viewBox', `0 0 ${MAP_W} ${MAP_H}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    svg.innerHTML = `
      <defs>
        <linearGradient id="usaLandGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#102044" stop-opacity="0.95"/>
          <stop offset="55%" stop-color="#0d1836" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#132048" stop-opacity="0.95"/>
        </linearGradient>
        <linearGradient id="mexicoLandGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#221734" stop-opacity="0.95"/>
          <stop offset="60%" stop-color="#1a122c" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="#29172e" stop-opacity="0.95"/>
        </linearGradient>
        <linearGradient id="tourRouteGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#ffd426"/>
          <stop offset="50%" stop-color="#ff6a00"/>
          <stop offset="100%" stop-color="#ff1f8f"/>
        </linearGradient>
        <filter id="neonGlowSoft" x="-12%" y="-12%" width="124%" height="124%">
          <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#00f0ff" flood-opacity="0.28"/>
        </filter>
        <filter id="neonGlowWarm" x="-12%" y="-12%" width="124%" height="124%">
          <feDropShadow dx="0" dy="0" stdDeviation="4.5" flood-color="#ff6a00" flood-opacity="0.32"/>
        </filter>
      </defs>
    `;

    this.worldGroup = document.createElementNS(SVG_NS, 'g');
    this.worldGroup.setAttribute('id', 'map-world-group');
    svg.appendChild(this.worldGroup);

    // Background Grid + Ocean Contour Rings + Stylized USA & Mexico Landmasses
    const geoLayer = document.createElementNS(SVG_NS, 'g');
    geoLayer.innerHTML = this.buildGeographySvgMarkup();
    this.worldGroup.appendChild(geoLayer);

    // Dynamic Layers
    this.edgesLayer = document.createElementNS(SVG_NS, 'g');
    this.tourLayer = document.createElementNS(SVG_NS, 'g');
    this.shieldsLayer = document.createElementNS(SVG_NS, 'g');
    this.fxLayer = document.createElementNS(SVG_NS, 'g');
    this.pinsLayer = document.createElementNS(SVG_NS, 'g');

    this.worldGroup.appendChild(this.edgesLayer);
    this.worldGroup.appendChild(this.tourLayer);
    this.worldGroup.appendChild(this.shieldsLayer);
    this.worldGroup.appendChild(this.fxLayer);
    this.worldGroup.appendChild(this.pinsLayer);

    this.svgEl = svg;
    this.viewportEl.appendChild(svg);
  }

  private buildGeographySvgMarkup(): string {
    // Lat/Long Google Maps coordinate grid
    const gridLines: string[] = [];
    const latLabels = ['48°N', '42°N', '36°N', '30°N', '24°N', '18°N'];
    for (let i = 0; i < latLabels.length; i++) {
      const y = 75 + i * 105;
      gridLines.push(
        `<line class="map-grid-line" x1="-200" y1="${y}" x2="1200" y2="${y}"/>`,
        `<text class="map-grid-label" x="14" y="${y - 4}">${latLabels[i]}</text>`,
      );
    }
    const lonLabels = ['125°W', '115°W', '105°W', '95°W', '85°W', '75°W', '65°W'];
    for (let i = 0; i < lonLabels.length; i++) {
      const x = 115 + i * 135;
      gridLines.push(
        `<line class="map-grid-line" x1="${x}" y1="-100" x2="${x}" y2="820"/>`,
        `<text class="map-grid-label" x="${x + 4}" y="22">${lonLabels[i]}</text>`,
      );
    }

    // Subtle ocean bathymetry rings & region ocean labels
    const oceanMarkup = `
      <ellipse class="map-ocean-ring" cx="635" cy="490" rx="125" ry="62"/>
      <ellipse class="map-ocean-ring" cx="635" cy="490" rx="168" ry="86"/>
      <ellipse class="map-ocean-ring" cx="85" cy="310" rx="145" ry="130"/>
      <ellipse class="map-ocean-ring" cx="920" cy="340" rx="145" ry="185"/>
      <text class="map-water-label" x="28" y="316">PACIFIC OCEAN</text>
      <text class="map-water-label" x="556" y="492">GULF OF MEXICO</text>
      <text class="map-water-label" x="822" y="364">ATLANTIC</text>
    `;

    // Stylized Contiguous USA Silhouette (0..1000 x 0..700 projection)
    const usaPath = `
      M 122 68
      L 185 66 L 265 68 L 365 70 L 465 72 L 545 78 L 598 106
      L 648 120 L 694 136 L 742 138 L 790 122 L 836 98 L 882 70
      L 924 66 L 938 100 L 912 130 L 892 154 L 906 176 L 884 192 L 860 210
      L 852 240 L 836 270 L 818 304 L 796 340 L 774 366 L 784 406
      L 768 432 L 746 428 L 732 394 L 702 384 L 664 392 L 626 404
      L 584 406 L 548 414 L 516 436 L 486 434 L 444 422 L 386 406
      L 322 396 L 266 384 L 214 374 L 174 358 L 140 318 L 118 268
      L 108 210 L 110 144 Z
    `;

    // Great Lakes silhouettes
    const lakesPath = `
      M 588 96 Q 618 86 644 104 Q 620 114 588 106 Z
      M 638 112 Q 652 136 644 164 Q 630 160 628 132 Z
      M 656 114 Q 684 118 692 142 Q 672 150 658 138 Z
      M 686 156 Q 716 150 734 144 Q 720 164 690 166 Z
      M 730 134 Q 752 128 766 134 Q 750 142 730 140 Z
    `;

    // Stylized Mexico Silhouette (Baja Peninsula + Mainland + Yucatán Peninsula)
    const mexicoPath = `
      M 184 374
      L 216 382 L 268 394 L 324 404 L 386 414 L 444 430 L 488 442 L 512 444
      L 516 496 L 534 548 L 564 576 L 594 578 L 610 554 L 656 554 L 666 596
      L 636 624 L 596 634 L 566 660 L 522 656 L 456 628 L 388 590 L 344 546
      L 318 504 L 278 456 L 238 416 L 222 406 L 246 452 L 268 498 L 254 506
      L 222 464 L 194 416 Z
    `;

    // Glowing US-Mexico border highlight
    const borderPath = `M 184 374 L 216 382 L 268 394 L 324 404 L 386 414 L 444 430 L 488 442 L 512 444`;

    // Alaska & Hawaii Inset Frames (bottom-left Pacific, aligned cleanly with AK & HI pins)
    const insetsMarkup = `
      <g class="map-inset-alaska">
        <rect class="map-inset-box" x="18" y="428" width="132" height="136"/>
        <text class="map-inset-title" x="28" y="446">AK • ALASKA</text>
        <path class="map-land-usa" d="M 48 482 L 78 466 L 108 470 L 124 490 L 136 530 L 126 538 L 108 518 L 90 526 L 72 536 L 44 550 L 34 542 L 54 518 L 38 504 L 36 490 Z"/>
      </g>
      <g class="map-inset-hawaii">
        <rect class="map-inset-box" x="156" y="476" width="88" height="88"/>
        <text class="map-inset-title" x="165" y="493">HI • HAWAII</text>
        <circle class="map-land-usa" cx="176" cy="510" r="4"/>
        <circle class="map-land-usa" cx="190" cy="516" r="5"/>
        <circle class="map-land-usa" cx="205" cy="522" r="6.5"/>
        <circle class="map-land-usa" cx="222" cy="534" r="8.5"/>
      </g>
    `;

    return `
      <g class="map-grid-layer">${gridLines.join('')}</g>
      <g class="map-ocean-layer">${oceanMarkup}</g>
      <path class="map-land-usa" d="${usaPath}"/>
      <path class="map-lakes" d="${lakesPath}"/>
      <path class="map-land-mexico" d="${mexicoPath}"/>
      <path class="map-border-line" d="${borderPath}"/>
      ${insetsMarkup}
    `;
  }

  private buildSearchAndTourPanel(): void {
    const panel = document.createElement('div');
    panel.className = 'gmaps-search-panel';

    // Google Maps Search Box
    const searchBox = document.createElement('div');
    searchBox.className = 'gmaps-search-box';
    searchBox.innerHTML = `
      <span class="gmaps-pin-icon" aria-hidden="true">📍</span>
      <input
        type="text"
        class="gmaps-search-input"
        placeholder="Search states, Mexico, I-95, Route 66..."
        aria-label="Search stops by state, city, or highway"
      />
      <button type="button" class="gmaps-search-clear hidden" title="Clear search">✕</button>
      <div class="gmaps-search-results hidden"></div>
    `;
    panel.appendChild(searchBox);

    this.searchInput = searchBox.querySelector('.gmaps-search-input') as HTMLInputElement;
    this.searchClearBtn = searchBox.querySelector('.gmaps-search-clear') as HTMLButtonElement;
    this.searchResultsEl = searchBox.querySelector('.gmaps-search-results') as HTMLDivElement;

    this.searchInput.addEventListener('input', () => this.renderSearchResults());
    this.searchInput.addEventListener('focus', () => this.renderSearchResults());
    this.searchClearBtn.addEventListener('click', () => {
      this.searchInput.value = '';
      this.renderSearchResults();
      this.searchInput.focus();
    });

    // Tour Race Board & 9-Category Color-Palette Switcher (500 Races!)
    const tourCard = document.createElement('div');
    tourCard.className = 'gmaps-tour-card';
    tourCard.innerHTML = `
      <div class="tour-card-top">
        <span class="tour-card-label">🎨 500-Race Circuits</span>
        <div class="tour-card-actions">
          <button type="button" class="freeroam-toggle" title="Toggle Free Roam access to all 500 races">
            🌐 FREE ROAM
          </button>
          <button type="button" class="tour-collapse-btn" title="Collapse Circuits & Boards" aria-label="Toggle Circuits" aria-expanded="true">
            ▴
          </button>
        </div>
      </div>
      <div class="map-category-pills" role="tablist" aria-label="Color Palette Circuits"></div>
      <div class="tour-pills"></div>
      <div class="tour-strip-wrap">
        <div class="tour-strip-header">
          <span>Tour Stopping Points</span>
          <span class="mono tour-progress-label">0 / 0</span>
        </div>
        <div class="tour-strip"></div>
      </div>
    `;
    panel.appendChild(tourCard);

    this.tourCardEl = tourCard;
    this.freeRoamBtn = tourCard.querySelector('.freeroam-toggle') as HTMLButtonElement;
    this.tourCollapseBtn = tourCard.querySelector('.tour-collapse-btn') as HTMLButtonElement;
    this.categoryPillsEl = tourCard.querySelector('.map-category-pills') as HTMLDivElement;
    this.tourPillsEl = tourCard.querySelector('.tour-pills') as HTMLDivElement;
    this.tourStripEl = tourCard.querySelector('.tour-strip') as HTMLDivElement;
    this.tourProgressLabel = tourCard.querySelector('.tour-progress-label') as HTMLSpanElement;

    this.freeRoamBtn.addEventListener('click', () => {
      const next = !this.state.freeRoamAllStates;
      this.state.freeRoamAllStates = next;
      this.renderAll();
      this.callbacks.onToggleFreeRoam(next);
    });

    this.tourCollapseBtn.addEventListener('click', () => {
      this.tourCardCollapsed = !this.tourCardCollapsed;
      this.tourCardEl.classList.toggle('collapsed', this.tourCardCollapsed);
      this.tourCollapseBtn.textContent = this.tourCardCollapsed ? '▾' : '▴';
      this.tourCollapseBtn.title = this.tourCardCollapsed
        ? 'Expand Race Boards'
        : 'Collapse Race Boards';
      this.tourCollapseBtn.setAttribute('aria-expanded', String(!this.tourCardCollapsed));
    });

    this.rootEl.appendChild(panel);
  }

  private buildLegend(): void {
    const legend = document.createElement('div');
    legend.className = 'map-legend';
    legend.innerHTML = `
      <span class="legend-item">
        <span class="legend-swatch line" style="background:#00f0ff;box-shadow:0 0 8px #00f0ff"></span>
        Interstate
      </span>
      <span class="legend-item">
        <span class="legend-swatch line" style="background:linear-gradient(90deg,#ffd426,#ff1f8f)"></span>
        Active Tour
      </span>
      <span class="legend-item">
        <span class="legend-swatch" style="background:#19ff9d;box-shadow:0 0 8px #19ff9d"></span>
        Conquered
      </span>
      <span class="legend-item">
        <span class="legend-swatch" style="background:#ffd426;box-shadow:0 0 8px #ffd426"></span>
        Selected / Stackman
      </span>
      <span class="legend-item">
        <span class="legend-swatch" style="background:#ff6a00;box-shadow:0 0 8px #ff6a00"></span>
        Mexico
      </span>
      <span class="legend-gps">GPS 37.09°N, 95.71°W</span>
    `;
    this.gpsReadoutEl = legend.querySelector('.legend-gps') as HTMLSpanElement;
    this.rootEl.appendChild(legend);
  }

  private buildControlsAndPegmanDock(): void {
    const dock = document.createElement('div');
    dock.className = 'gmaps-controls-dock';

    // Zoom + / - / Reset / Fit Tour Stack
    const zoomStack = document.createElement('div');
    zoomStack.className = 'map-zoom-stack';
    zoomStack.innerHTML = `
      <button type="button" class="map-ctrl-btn" data-action="zoom-in" title="Zoom In">+</button>
      <button type="button" class="map-ctrl-btn" data-action="zoom-out" title="Zoom Out">−</button>
      <button type="button" class="map-ctrl-btn" data-action="center" title="Reset USA & Mexico View">⌖</button>
      <button type="button" class="map-ctrl-btn" data-action="fit-tour" title="Fit Active Race Board">🗺</button>
    `;
    zoomStack.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'zoom-in') this.zoomAtPoint(1.24, MAP_W * 0.5, MAP_H * 0.5);
      else if (action === 'zoom-out') this.zoomAtPoint(0.8, MAP_W * 0.5, MAP_H * 0.5);
      else if (action === 'center') this.resetCamera();
      else if (action === 'fit-tour') this.fitActiveTour();
    });
    dock.appendChild(zoomStack);

    // Authentic Draggable Yellow Pegman Street View Dock
    const pegDock = document.createElement('div');
    pegDock.className = 'pegman-dock';
    pegDock.title = 'Drag Stackman onto ANY state or Mexico pin on the map!';
    pegDock.innerHTML = `
      <div class="pegman-avatar-wrap">${createPegmanSvgMarkup(38)}</div>
      <span class="pegman-dock-label">DRAG STACKMAN</span>
      <span class="pegman-dock-sub">Drop on any pin</span>
    `;
    pegDock.addEventListener('pointerdown', (e) => this.startPegmanDrag(e));
    this.pegmanDockEl = pegDock;
    dock.appendChild(pegDock);

    this.rootEl.appendChild(dock);
  }

  // =========================================================================
  // Rendering Methods
  // =========================================================================

  private renderAll(): void {
    this.renderHighwayEdges();
    this.renderTourRoute();
    this.renderCorridorShields();
    this.renderPins();
    this.renderTourPanel();
    this.renderTourStrip();
    this.renderStreetViewCard();
  }

  private renderHighwayEdges(): void {
    this.edgesLayer.innerHTML = '';
    const seen = new Set<string>();
    const frag = document.createDocumentFragment();

    for (const stop of this.state.stops) {
      for (const nId of stop.neighbors) {
        const neighbor = this.stopMap.get(nId);
        if (!neighbor) continue;
        const key = stop.id < nId ? `${stop.id}__${nId}` : `${nId}__${stop.id}`;
        if (seen.has(key)) continue;
        seen.add(key);

        // Skip long ocean jump lines to AK/HI insets so map stays crisp
        const dx = neighbor.mapPos.x - stop.mapPos.x;
        const dy = neighbor.mapPos.y - stop.mapPos.y;
        const dist = Math.hypot(dx, dy);
        const isInsetJump =
          stop.code === 'AK' || stop.code === 'HI' || neighbor.code === 'AK' || neighbor.code === 'HI';

        const d = this.buildCurvePath(stop.mapPos, neighbor.mapPos, isInsetJump ? 0.14 : 0.06);
        const isMexico = stop.country === 'MEXICO' || neighbor.country === 'MEXICO';

        if (!isInsetJump) {
          const glow = document.createElementNS(SVG_NS, 'path');
          glow.setAttribute('d', d);
          glow.setAttribute('class', 'map-edge-glow');
          frag.appendChild(glow);
        }

        const line = document.createElementNS(SVG_NS, 'path');
        line.setAttribute('d', d);
        line.setAttribute('class', isMexico ? 'map-edge-mexico' : 'map-edge-std');
        if (isInsetJump || dist > 260) {
          line.setAttribute('stroke-dasharray', '4 5');
          line.setAttribute('opacity', '0.5');
        }
        frag.appendChild(line);
      }
    }

    this.edgesLayer.appendChild(frag);
  }

  private renderTourRoute(): void {
    this.tourLayer.innerHTML = '';
    const tour = this.getActiveTour();
    if (!tour || tour.stopIds.length < 2) return;

    const segments: string[] = [];
    for (let i = 0; i < tour.stopIds.length - 1; i++) {
      const a = this.stopMap.get(tour.stopIds[i]);
      const b = this.stopMap.get(tour.stopIds[i + 1]);
      if (!a || !b) continue;
      // Avoid drawing massive jagged lines across insets
      const isInset =
        a.code === 'AK' || a.code === 'HI' || b.code === 'AK' || b.code === 'HI';
      segments.push(this.buildCurvePath(a.mapPos, b.mapPos, isInset ? 0.12 : 0.08));
    }

    if (segments.length === 0) return;
    const combinedD = segments.join(' ');

    const glow = document.createElementNS(SVG_NS, 'path');
    glow.setAttribute('d', combinedD);
    glow.setAttribute('class', 'map-edge-tour-glow');

    const route = document.createElementNS(SVG_NS, 'path');
    route.setAttribute('d', combinedD);
    route.setAttribute('class', 'map-edge-tour');

    this.tourLayer.appendChild(glow);
    this.tourLayer.appendChild(route);
  }

  private renderCorridorShields(): void {
    this.shieldsLayer.innerHTML = '';

    // Authentic mini highway shields placed along iconic corridors
    const shields: Array<{
      label: string;
      kind: 'interstate' | 'us66' | 'mexico';
      x: number;
      y: number;
    }> = [
      { label: 'I-95', kind: 'interstate', x: 846, y: 274 },
      { label: '66', kind: 'us66', x: 472, y: 294 },
      { label: 'I-10', kind: 'interstate', x: 526, y: 392 },
      { label: 'I-5', kind: 'interstate', x: 130, y: 204 },
      { label: 'MEX-15', kind: 'mexico', x: 326, y: 492 },
    ];

    const frag = document.createDocumentFragment();
    for (const sh of shields) {
      const g = document.createElementNS(SVG_NS, 'g');
      g.setAttribute('class', 'map-shield-group');
      g.setAttribute('transform', `translate(${sh.x}, ${sh.y})`);

      if (sh.kind === 'interstate') {
        g.innerHTML = `
          <rect x="-13" y="-9" width="26" height="18" rx="5" fill="#0b4bb3" stroke="#ffffff" stroke-width="1.2"/>
          <rect x="-12.5" y="-8.5" width="25" height="5" rx="2.5" fill="#d41e3a"/>
          <text class="map-shield-text" x="0" y="2.2" fill="#ffffff">${sh.label}</text>
        `;
      } else if (sh.kind === 'us66') {
        g.innerHTML = `
          <rect x="-11" y="-10" width="22" height="20" rx="4" fill="#f6f9ff" stroke="#0b132b" stroke-width="1.4"/>
          <text class="map-shield-text" x="0" y="-4" fill="#0b132b" style="font-size:4.8px">US</text>
          <text class="map-shield-text" x="0" y="3.5" fill="#0b132b" style="font-size:8.5px">66</text>
        `;
      } else {
        g.innerHTML = `
          <rect x="-17" y="-9" width="34" height="18" rx="4.5" fill="#063d26" stroke="#ffd426" stroke-width="1.2"/>
          <text class="map-shield-text" x="0" y="0.5" fill="#ffffff" style="font-size:6.5px">${sh.label}</text>
        `;
      }
      frag.appendChild(g);
    }

    this.shieldsLayer.appendChild(frag);
  }

  private renderPins(): void {
    this.pinsLayer.innerHTML = '';
    this.pinElements.clear();

    const nextTourId = this.getNextTourStopId();
    const frag = document.createDocumentFragment();

    // Sort so selected & completed pins draw cleanly on top
    const ordered = [...this.state.stops].sort((a, b) => {
      if (a.id === this.state.currentStopId) return 1;
      if (b.id === this.state.currentStopId) return -1;
      return a.tourOrder - b.tourOrder;
    });

    const activeCat = getCategoryById(this.state.activeCategoryId);
    const routeGrad = this.svgEl.querySelector('#tourRouteGrad');
    if (routeGrad) {
      const stops = routeGrad.querySelectorAll('stop');
      if (stops.length >= 3) {
        stops[0].setAttribute('stop-color', activeCat.palette.neonPrimary);
        stops[1].setAttribute('stop-color', activeCat.palette.roadAccent);
        stops[2].setAttribute('stop-color', activeCat.palette.neonSecondary);
      }
    }

    for (const stop of ordered) {
      const resolvedRace = this.resolveActiveRace(stop);
      const isEligibleInCategory = !activeCat.apexOnly || isApexHub(stop.id);
      const rec = this.state.records[resolvedRace.id];
      const completed = isEligibleInCategory && Boolean(rec?.completed);
      const selected = stop.id === this.state.currentStopId;
      const isNext = stop.id === nextTourId && !completed && isEligibleInCategory;
      const unlocked = this.isStopUnlocked(stop);
      const isDropHover = stop.id === this.dragHoverStopId;

      const g = document.createElementNS(SVG_NS, 'g');
      const classes = ['map-pin'];
      if (stop.country === 'MEXICO') classes.push('mexico');
      if (completed) classes.push('completed');
      if (isNext) classes.push('next-tour');
      if (selected) classes.push('selected');
      if (!unlocked || !isEligibleInCategory) classes.push('locked');
      if (isDropHover) classes.push('drop-hover');

      g.setAttribute('class', classes.join(' '));
      g.setAttribute('data-stop-id', stop.id);
      g.setAttribute('transform', `translate(${stop.mapPos.x}, ${stop.mapPos.y})`);

      const codeWidth = Math.max(20, stop.code.length * 6 + 7);
      const coreRadius = selected ? 7.2 : isNext ? 6.2 : 5.4;

      g.innerHTML = `
        <circle class="pin-hit-area pin-hit" cx="0" cy="0" r="18" fill="transparent"/>
        <circle class="pin-drop-ring" cx="0" cy="0" r="13.5" pointer-events="none"/>
        <circle class="pin-halo" cx="0" cy="0" r="11" pointer-events="none"/>
        <circle class="pin-core" cx="0" cy="0" r="${coreRadius}" pointer-events="none"/>
        ${completed ? `<text class="pin-star" x="0" y="0.4" pointer-events="none">★</text>` : ''}
        <g transform="translate(0, 12.5)" pointer-events="none">
          <rect class="pin-code-bg" x="${-codeWidth / 2}" y="-5.5" width="${codeWidth}" height="11" pointer-events="none"/>
          <text class="pin-code-text" x="0" y="0.4" pointer-events="none">${escapeHtml(stop.code)}</text>
        </g>
      `;

      g.addEventListener('click', (e) => {
        e.stopPropagation();
        this.handlePinClick(stop);
      });

      g.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (this.isStopUnlocked(stop)) {
          this.callbacks.onLaunchStop(this.resolveActiveRace(stop).id);
        }
      });

      g.addEventListener('pointerenter', () => {
        if (!this.isPanning && !this.isDraggingPegman) {
          this.showTooltip(stop);
        }
      });

      g.addEventListener('pointerleave', () => {
        this.hideTooltip();
      });

      this.pinElements.set(stop.id, g);
      frag.appendChild(g);
    }

    this.pinsLayer.appendChild(frag);
  }

  private renderTourPanel(): void {
    this.freeRoamBtn.classList.toggle('active', this.state.freeRoamAllStates);
    this.freeRoamBtn.textContent = this.state.freeRoamAllStates
      ? '🌐 FREE ROAM: ON'
      : '🔒 TOUR MODE';

    // Render 9 Color-Palette Circuit Switcher Pills (500 Races!)
    this.categoryPillsEl.innerHTML = '';
    for (const cat of RACE_CATEGORIES) {
      const catRaces = getRacesForCategory(cat.id);
      const done = catRaces.filter((r) => Boolean(this.state.records[r.id]?.completed)).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-cat-pill${cat.id === this.state.activeCategoryId ? ' active' : ''}`;
      btn.style.setProperty('--cat-accent', cat.badgeColor);
      btn.title = `Tier ${cat.tier}: ${cat.name} (${cat.paletteLabel}) — ${done}/${catRaces.length} cleared`;
      btn.innerHTML = `
        <span class="map-cat-dot" style="background:${cat.palette.neonPrimary};box-shadow:0 0 6px ${cat.palette.neonSecondary}"></span>
        <span class="map-cat-label">${cat.emoji} ${escapeHtml(cat.shortName)}</span>
        <span class="map-cat-count mono">${done}/${catRaces.length}</span>
      `;
      btn.addEventListener('click', () => {
        this.state.activeCategoryId = cat.id;
        if (cat.apexOnly && !isApexHub(this.state.currentStopId)) {
          this.state.currentStopId = 'FL';
        }
        this.renderAll();
        this.callbacks.onSelectCategory(cat.id);
      });
      this.categoryPillsEl.appendChild(btn);
    }

    this.tourPillsEl.innerHTML = '';
    for (const tour of this.state.tours) {
      const done = tour.stopIds.filter((id) =>
        Boolean(this.getStopRecordForActiveCategory(id)?.completed)
      ).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tour-pill-btn${tour.id === this.state.activeTourId ? ' active' : ''}`;
      btn.style.setProperty('--tour-accent', tour.badgeColor || '#ffd426');
      btn.innerHTML = `
        <span class="tour-pill-name">${escapeHtml(tour.name)}</span>
        <span class="tour-pill-meta">${done}/${tour.stopIds.length} stops • +$${tour.bonusCash.toLocaleString()}</span>
      `;
      btn.addEventListener('click', () => {
        this.state.activeTourId = tour.id;
        this.renderAll();
        this.fitActiveTour();
        this.callbacks.onSelectTour(tour.id);
      });
      this.tourPillsEl.appendChild(btn);
    }
  }

  private renderTourStrip(): void {
    this.tourStripEl.innerHTML = '';
    const tour = this.getActiveTour();
    if (!tour) {
      this.tourProgressLabel.textContent = '0 / 0';
      return;
    }

    const doneCount = tour.stopIds.filter((id) =>
      Boolean(this.getStopRecordForActiveCategory(id)?.completed)
    ).length;
    this.tourProgressLabel.textContent = `${doneCount} / ${tour.stopIds.length}`;

    tour.stopIds.forEach((stopId, idx) => {
      const stop = this.stopMap.get(stopId);
      if (!stop) return;
      const completed = Boolean(this.getStopRecordForActiveCategory(stopId)?.completed);
      const isCurrent = stopId === this.state.currentStopId;

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `tour-stop-chip${completed ? ' completed' : ''}${isCurrent ? ' current' : ''}`;
      chip.title = `${stop.city}, ${stop.name} (${stop.highway})`;
      chip.textContent = `${completed ? '✓ ' : ''}${stop.code}`;
      chip.addEventListener('click', () => {
        this.handlePinClick(stop);
        this.focusOnStop(stop.id, Math.max(this.zoom, 1.3));
      });
      this.tourStripEl.appendChild(chip);

      if (idx < tour.stopIds.length - 1) {
        const arrow = document.createElement('span');
        arrow.className = 'tour-stop-arrow';
        arrow.textContent = '›';
        this.tourStripEl.appendChild(arrow);
      }
    });
  }

  private renderSearchResults(): void {
    const q = this.searchInput.value.trim().toLowerCase();
    this.searchClearBtn.classList.toggle('hidden', q.length === 0);

    if (!q) {
      this.searchResultsEl.classList.add('hidden');
      this.searchResultsEl.innerHTML = '';
      return;
    }

    const matches = this.state.stops
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q) ||
          s.highway.toLowerCase().includes(q) ||
          s.country.toLowerCase().includes(q) ||
          s.region.toLowerCase().includes(q) ||
          s.snatchZoneName.toLowerCase().includes(q) ||
          s.relicName.toLowerCase().includes(q),
      )
      .slice(0, 8);

    this.searchResultsEl.innerHTML = '';
    if (matches.length === 0) {
      this.searchResultsEl.innerHTML = `<div style="padding:10px 12px;font-size:0.8rem;color:#65799e;">No highway stop matches "${escapeHtml(q)}"</div>`;
      this.searchResultsEl.classList.remove('hidden');
      return;
    }

    for (const stop of matches) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'gmaps-search-item';
      item.innerHTML = `
        <div class="gmaps-search-item-main">
          <span class="gmaps-search-item-name">${escapeHtml(stop.city)}, ${escapeHtml(stop.name)}</span>
          <span class="gmaps-search-item-sub">${escapeHtml(stop.highway)} • ${escapeHtml(stop.snatchZoneName)}</span>
        </div>
        <span class="gmaps-search-item-code">${escapeHtml(stop.code)}</span>
      `;
      item.addEventListener('click', () => {
        this.searchInput.value = '';
        this.searchResultsEl.classList.add('hidden');
        this.searchClearBtn.classList.add('hidden');
        this.handlePinClick(stop);
        this.focusOnStop(stop.id, 1.55);
      });
      this.searchResultsEl.appendChild(item);
    }

    this.searchResultsEl.classList.remove('hidden');
  }

  private renderStreetViewCard(): void {
    const baseStop =
      this.stopMap.get(this.state.currentStopId) ?? this.state.stops[0];

    this.rootEl.classList.toggle('card-open', this.cardOpen && Boolean(baseStop));
    this.cardEl.classList.toggle('open', this.cardOpen && Boolean(baseStop));

    if (!baseStop) {
      this.cardEl.innerHTML = '';
      return;
    }

    const stop = this.resolveActiveRace(baseStop);
    const stopRaces = getRacesForStop(baseStop.id);
    const stopClearedCount = stopRaces.filter((r) => Boolean(this.state.records[r.id]?.completed)).length;
    const rec = this.state.records[stop.id];
    const unlocked = this.isStopUnlocked(baseStop);
    const flag = stop.country === 'MEXICO' ? '🇲🇽 MEXICO' : '🇺🇸 USA';
    const flames = '🔥'.repeat(stop.difficulty) + '·'.repeat(5 - stop.difficulty);
    const stars = rec
      ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars)
      : '☆☆☆';
    const sceneryLabel = stop.theme.landmarkStyle.replace(/_/g, ' ').toUpperCase();

    const categorySwatchesHtml = stopRaces
      .map((race) => {
        const cat = getCategoryById(race.categoryId ?? 'sunset_cruiser');
        const isSelected = race.id === stop.id;
        const isDone = Boolean(this.state.records[race.id]?.completed);
        return `
          <button
            type="button"
            class="sv-cat-swatch${isSelected ? ' active' : ''}${isDone ? ' done' : ''}"
            data-sv-cat="${escapeHtml(cat.id)}"
            title="Race #${race.raceNumber}/500 • ${escapeHtml(cat.name)} (${escapeHtml(cat.paletteLabel)}) • $${race.rewardCash.toLocaleString()}"
            style="--sw-a:${race.theme.neonPrimary};--sw-b:${race.theme.neonSecondary};"
          >
            <span class="sv-cat-bar" style="background:linear-gradient(90deg,${race.theme.skyHorizon},${race.theme.neonPrimary})"></span>
            <span class="sv-cat-name">${cat.emoji} ${escapeHtml(cat.shortName)}</span>
            <span class="sv-cat-num mono">${isDone ? '✓' : `#${race.raceNumber}`}</span>
          </button>
        `;
      })
      .join('');

    const neighborButtons = baseStop.neighbors
      .map((id) => this.stopMap.get(id))
      .filter((s): s is RouteStop => Boolean(s))
      .map(
        (n) =>
          `<button type="button" class="sv-neighbor-btn" data-neighbor="${escapeHtml(n.id)}">${escapeHtml(n.code)} • ${escapeHtml(n.city)}</button>`,
      )
      .join('');

    this.cardEl.innerHTML = `
      <div class="sv-hero">
        ${createStreetViewBackdrop(stop)}
        <div class="sv-hero-top">
          <span class="sv-region-badge">${flag} • ${escapeHtml(sceneryLabel)}</span>
          <button type="button" class="sv-close-btn" title="Close Street View preview">✕</button>
        </div>
        <div class="sv-hero-bottom">
          <div class="sv-title-block">
            <span class="sv-city-eyebrow">RACE #${stop.raceNumber ?? 1}/500 • ${escapeHtml(stop.categoryEmoji ?? '🌅')} ${escapeHtml(stop.categoryName ?? 'Sunset Cruiser')}</span>
            <h2 class="sv-state-title">${escapeHtml(stop.name)}</h2>
          </div>
          <div class="sv-shield-wrap">
            ${createHighwayShieldSvg(stop.highway, stop.country)}
          </div>
        </div>
      </div>

      <div class="sv-body">
        <div class="sv-cat-section">
          <div class="sv-cat-header">
            <span>🎨 Palette Circuits at ${escapeHtml(stop.city)} (${stopClearedCount}/${stopRaces.length})</span>
            <span class="mono" style="color:${stop.theme.neonPrimary}">TIER ${stop.categoryTier ?? 1}</span>
          </div>
          <div class="sv-cat-grid">${categorySwatchesHtml}</div>
        </div>

        <div class="sv-snatch-box">
          <span class="sv-box-kicker">⚡ Snatch &amp; Grab Heist Zone</span>
          <span class="sv-box-value">${escapeHtml(stop.snatchZoneName)}</span>
        </div>

        <div class="sv-relic-row">
          <div class="sv-relic-info">
            <span class="sv-relic-kicker">🏆 State Relic Target</span>
            <span class="sv-relic-name">${escapeHtml(stop.relicName)}</span>
          </div>
          <span class="sv-relic-status${rec?.relicSnatched ? ' snatched' : ''}">
            ${rec?.relicSnatched ? '✓ SNATCHED' : 'AVAILABLE'}
          </span>
        </div>

        <div class="sv-stats-grid">
          <div class="sv-stat-tile">
            <span class="sv-stat-label">Route Distance</span>
            <span class="sv-stat-val">${((stop.distanceMeters * 2) / 1000).toFixed(1)} km</span>
          </div>
          <div class="sv-stat-tile">
            <span class="sv-stat-label">Speed Boost</span>
            <span class="sv-stat-val" style="color:${stop.theme.neonPrimary}">${Math.round((stop.speedMultiplier ?? 1) * 100)}%</span>
          </div>
          <div class="sv-stat-tile">
            <span class="sv-stat-label">Payout Reward</span>
            <span class="sv-stat-val" style="color:#ffd426">$${stop.rewardCash.toLocaleString()}</span>
          </div>
          <div class="sv-stat-tile">
            <span class="sv-stat-label">Heat Level</span>
            <span class="sv-stat-val" style="font-size:0.84rem">${flames}</span>
          </div>
        </div>

        <div class="sv-record-box">
          <div>
            <div class="sv-stat-label">Best Record (${escapeHtml(stop.categoryName ?? 'Sunset')})</div>
            <div class="mono" style="font-size:0.84rem;font-weight:700;color:#f4f8ff">
              ${
                rec?.completed
                  ? `${rec.bestScore.toLocaleString()} pts • #${rec.bestPlace} • ${formatTime(rec.bestTime)}`
                  : 'Unconquered — Be the first!'
              }
            </div>
          </div>
          <span class="sv-stars" aria-label="${rec?.stars ?? 0} of 3 stars">${stars}</span>
        </div>

        ${
          neighborButtons
            ? `
          <div class="sv-neighbors-block">
            <span class="sv-neighbors-label">Follow Map Deeper • Connected Highways</span>
            <div class="sv-neighbors-list">${neighborButtons}</div>
          </div>
        `
            : ''
        }
      </div>

      <div class="sv-footer">
        <button type="button" class="btn-drop-pegman" ${unlocked ? '' : 'disabled'}>
          <span>${unlocked ? `🔥 DROP STACKMAN • RACE #${stop.raceNumber ?? 1}` : '🔒 CONQUER NEIGHBOR OR ENABLE FREE ROAM'}</span>
        </button>
      </div>
    `;

    // Wire card buttons
    this.cardEl.querySelector('.sv-close-btn')?.addEventListener('click', () => {
      this.cardOpen = false;
      this.renderStreetViewCard();
    });

    this.cardEl.querySelector('.btn-drop-pegman')?.addEventListener('click', () => {
      if (!unlocked) return;
      this.callbacks.onLaunchStop(stop.id);
    });

    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-sv-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCat = btn.dataset.svCat as RaceCategoryId;
        if (!nextCat) return;
        this.state.activeCategoryId = nextCat;
        this.renderAll();
        this.callbacks.onSelectCategory(nextCat);
      });
    });

    this.cardEl.querySelectorAll<HTMLButtonElement>('.sv-neighbor-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.neighbor;
        if (!targetId) return;
        const target = this.stopMap.get(targetId);
        if (target) {
          this.handlePinClick(target);
          this.focusOnStop(target.id, Math.max(this.zoom, 1.3));
        }
      });
    });
  }

  // =========================================================================
  // Interactions: Pan, Zoom, Tooltips, Pin Click & Draggable Pegman
  // =========================================================================

  private bindViewportEvents(): void {
    this.viewportEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.isDraggingPegman) return;
      // Ignore direct clicks on pins so click/dblclick stay crisp
      if ((e.target as Element).closest('.map-pin')) return;

      this.isPanning = true;
      this.viewportEl.classList.add('panning');
      this.panStartClientX = e.clientX;
      this.panStartClientY = e.clientY;
      this.panOriginX = this.panX;
      this.panOriginY = this.panY;
      this.hideTooltip();
    });

    this.viewportEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.14 : 0.88;
        const svgPt = this.clientToSvg(e.clientX, e.clientY);
        this.zoomAtPoint(factor, svgPt.x, svgPt.y);
      },
      { passive: false },
    );

    this.viewportEl.addEventListener('pointermove', (e) => {
      const svgPt = this.clientToWorldSvg(e.clientX, e.clientY);
      const lat = (50 - (svgPt.y / MAP_H) * 34).toFixed(2);
      const lon = (128 - (svgPt.x / MAP_W) * 62).toFixed(2);
      this.gpsReadoutEl.textContent = `GPS ${lat}°N, ${lon}°W`;
    });
  }

  private handlePinClick(stop: RouteStop): void {
    this.state.currentStopId = stop.id;
    this.cardOpen = true;
    this.hideTooltip();
    this.renderPins();
    this.renderTourStrip();
    this.renderStreetViewCard();
    this.callbacks.onSelectStop(stop.id);
  }

  private startPegmanDrag(e: PointerEvent): void {
    e.preventDefault();
    e.stopPropagation();

    this.isDraggingPegman = true;
    this.dragHoverStopId = null;
    this.pegmanDockEl.classList.add('dragging');
    this.viewportEl.classList.add('pegman-dragging');
    this.hideTooltip();

    const ghost = document.createElement('div');
    ghost.className = 'pegman-drag-ghost';
    ghost.innerHTML = `
      ${createPegmanSvgMarkup(46)}
      <div class="pegman-drag-shadow"></div>
      <div class="pegman-drag-badge">DROP ON ANY STATE PIN</div>
    `;
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    document.body.appendChild(ghost);
    this.dragGhostEl = ghost;
  }

  private onWindowPointerMove(e: PointerEvent): void {
    if (this.isDraggingPegman && this.dragGhostEl) {
      this.dragGhostEl.style.left = `${e.clientX}px`;
      this.dragGhostEl.style.top = `${e.clientY}px`;

      const nearest = this.findNearestStopAtClient(e.clientX, e.clientY, 52);
      const nextId = nearest ? nearest.id : null;

      if (nextId !== this.dragHoverStopId) {
        if (this.dragHoverStopId) {
          this.pinElements.get(this.dragHoverStopId)?.classList.remove('drop-hover');
        }
        this.dragHoverStopId = nextId;
        if (this.dragHoverStopId) {
          this.pinElements.get(this.dragHoverStopId)?.classList.add('drop-hover');
        }

        const badge = this.dragGhostEl.querySelector('.pegman-drag-badge');
        if (badge) {
          if (nearest) {
            const alreadySelected = nearest.id === this.state.currentStopId && this.cardOpen;
            badge.textContent = alreadySelected
              ? `🔥 DROP TO RACE • ${nearest.city.toUpperCase()}, ${nearest.code}`
              : `📍 DROP ON ${nearest.city.toUpperCase()}, ${nearest.code} (${nearest.highway})`;
          } else {
            badge.textContent = 'DROP ON ANY STATE PIN';
          }
        }
      }
      return;
    }

    if (this.isPanning) {
      const rect = this.svgEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const scale = Math.min(rect.width / MAP_W, rect.height / MAP_H);
      const dxSvg = (e.clientX - this.panStartClientX) / scale;
      const dySvg = (e.clientY - this.panStartClientY) / scale;
      this.panX = this.panOriginX + dxSvg;
      this.panY = this.panOriginY + dySvg;
      this.clampPan();
      this.applyTransform();
    }
  }

  private onWindowPointerUp(e: PointerEvent): void {
    if (this.isDraggingPegman) {
      const droppedStop = this.dragHoverStopId
        ? this.stopMap.get(this.dragHoverStopId)
        : this.findNearestStopAtClient(e.clientX, e.clientY, 52);

      this.isDraggingPegman = false;
      this.pegmanDockEl.classList.remove('dragging');
      this.viewportEl.classList.remove('pegman-dragging');

      if (this.dragHoverStopId) {
        this.pinElements.get(this.dragHoverStopId)?.classList.remove('drop-hover');
        this.dragHoverStopId = null;
      }

      if (this.dragGhostEl) {
        this.dragGhostEl.remove();
        this.dragGhostEl = null;
      }

      if (droppedStop) {
        const wasAlreadySelected =
          droppedStop.id === this.state.currentStopId && this.cardOpen;
        this.spawnDropRipple(droppedStop.mapPos.x, droppedStop.mapPos.y);
        this.handlePinClick(droppedStop);
        this.focusOnStop(droppedStop.id, Math.max(this.zoom, 1.35));
        if (wasAlreadySelected && this.isStopUnlocked(droppedStop)) {
          this.callbacks.onLaunchStop(this.resolveActiveRace(droppedStop).id);
        }
      }
      return;
    }

    if (this.isPanning) {
      this.isPanning = false;
      this.viewportEl.classList.remove('panning');
    }
  }

  private onDocumentClick(e: MouseEvent): void {
    if (!(e.target as HTMLElement).closest('.gmaps-search-box')) {
      this.searchResultsEl.classList.add('hidden');
    }
  }

  private findNearestStopAtClient(
    clientX: number,
    clientY: number,
    maxDistPx: number,
  ): RouteStop | null {
    let best: RouteStop | null = null;
    let bestDist = maxDistPx;

    for (const stop of this.state.stops) {
      const screen = this.worldSvgToClient(stop.mapPos.x, stop.mapPos.y);
      const d = Math.hypot(screen.x - clientX, screen.y - clientY);
      if (d < bestDist) {
        bestDist = d;
        best = stop;
      }
    }
    return best;
  }

  private spawnDropRipple(x: number, y: number): void {
    const circle = document.createElementNS(SVG_NS, 'circle');
    circle.setAttribute('class', 'map-drop-ripple');
    circle.setAttribute('cx', String(x));
    circle.setAttribute('cy', String(y));
    circle.setAttribute('r', '8');
    this.fxLayer.appendChild(circle);
    window.setTimeout(() => circle.remove(), 720);
  }

  private showTooltip(baseStop: RouteStop): void {
    const stop = this.resolveActiveRace(baseStop);
    const rec = this.state.records[stop.id];
    const stars = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
    const rootRect = this.rootEl.getBoundingClientRect();
    const screen = this.worldSvgToClient(baseStop.mapPos.x, baseStop.mapPos.y);

    this.tooltipEl.innerHTML = `
      <div class="map-tooltip-header">
        <span class="map-tooltip-title">${escapeHtml(stop.name)}</span>
        <span class="map-tooltip-hwy">${escapeHtml(stop.categoryEmoji ?? '🌅')} #${stop.raceNumber ?? 1}</span>
      </div>
      <div class="map-tooltip-sub">${escapeHtml(stop.city)} • ${escapeHtml(stop.theme.landmarkStyle.replace(/_/g, ' '))}</div>
      <div class="map-tooltip-meta">
        <span>${stars}</span>
        <span>$${stop.rewardCash.toLocaleString()}</span>
      </div>
    `;
    this.tooltipEl.style.left = `${screen.x - rootRect.left}px`;
    this.tooltipEl.style.top = `${screen.y - rootRect.top}px`;
    this.tooltipEl.classList.remove('hidden');
  }

  private hideTooltip(): void {
    this.tooltipEl.classList.add('hidden');
  }

  // =========================================================================
  // Camera & Coordinate Math
  // =========================================================================

  private resetCamera(): void {
    this.zoom = 0.78;
    this.panX = this.cardOpen ? 82 : 112;
    this.panY = 58;
    this.clampPan();
    this.applyTransform();
  }

  private fitActiveTour(): void {
    const tour = this.getActiveTour();
    if (!tour || tour.stopIds.length === 0) {
      this.resetCamera();
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let count = 0;

    for (const id of tour.stopIds) {
      const s = this.stopMap.get(id);
      if (!s) continue;
      minX = Math.min(minX, s.mapPos.x);
      maxX = Math.max(maxX, s.mapPos.x);
      minY = Math.min(minY, s.mapPos.y);
      maxY = Math.max(maxY, s.mapPos.y);
      count++;
    }

    if (count === 0) {
      this.resetCamera();
      return;
    }

    const spanX = Math.max(180, maxX - minX + 180);
    const spanY = Math.max(160, maxY - minY + 180);
    const usableW = this.cardOpen ? MAP_W * 0.66 : MAP_W * 0.88;
    const usableH = MAP_H * 0.84;

    this.zoom = this.clamp(Math.min(usableW / spanX, usableH / spanY), 0.92, 2.1);
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const visualOffsetX = this.cardOpen ? -90 : 0;

    this.panX = MAP_W * 0.5 + visualOffsetX - cx * this.zoom;
    this.panY = MAP_H * 0.5 - cy * this.zoom;
    this.clampPan();
    this.applyTransform();
  }

  private zoomAtPoint(factor: number, svgX: number, svgY: number): void {
    const nextZoom = this.clamp(this.zoom * factor, 0.78, 3.2);
    const worldX = (svgX - this.panX) / this.zoom;
    const worldY = (svgY - this.panY) / this.zoom;

    this.zoom = nextZoom;
    this.panX = svgX - worldX * this.zoom;
    this.panY = svgY - worldY * this.zoom;
    this.clampPan();
    this.applyTransform();
  }

  private clampPan(): void {
    const maxOffset = 460 * this.zoom;
    this.panX = this.clamp(this.panX, MAP_W - MAP_W * this.zoom - 360, 360);
    this.panY = this.clamp(this.panY, MAP_H - MAP_H * this.zoom - 260, 260);
    if (!Number.isFinite(this.panX) || Math.abs(this.panX) > maxOffset + 900) this.panX = 0;
    if (!Number.isFinite(this.panY) || Math.abs(this.panY) > maxOffset + 900) this.panY = 0;
  }

  private applyTransform(): void {
    this.worldGroup.setAttribute(
      'transform',
      `translate(${this.panX.toFixed(2)}, ${this.panY.toFixed(2)}) scale(${this.zoom.toFixed(3)})`,
    );
  }

  private clientToSvg(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.svgEl.getBoundingClientRect();
    const scale = Math.min(rect.width / MAP_W, rect.height / MAP_H);
    const offsetX = (rect.width - MAP_W * scale) * 0.5;
    const offsetY = (rect.height - MAP_H * scale) * 0.5;
    return {
      x: (clientX - rect.left - offsetX) / scale,
      y: (clientY - rect.top - offsetY) / scale,
    };
  }

  private clientToWorldSvg(clientX: number, clientY: number): { x: number; y: number } {
    const pt = this.clientToSvg(clientX, clientY);
    return {
      x: (pt.x - this.panX) / this.zoom,
      y: (pt.y - this.panY) / this.zoom,
    };
  }

  private worldSvgToClient(worldX: number, worldY: number): { x: number; y: number } {
    const rect = this.svgEl.getBoundingClientRect();
    const scale = Math.min(rect.width / MAP_W, rect.height / MAP_H);
    const offsetX = (rect.width - MAP_W * scale) * 0.5;
    const offsetY = (rect.height - MAP_H * scale) * 0.5;

    const svgX = worldX * this.zoom + this.panX;
    const svgY = worldY * this.zoom + this.panY;
    return {
      x: rect.left + offsetX + svgX * scale,
      y: rect.top + offsetY + svgY * scale,
    };
  }

  private buildCurvePath(
    a: { x: number; y: number },
    b: { x: number; y: number },
    bend = 0.06,
  ): string {
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const cx = mx - dy * bend;
    const cy = my + dx * bend;
    return `M ${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
  }

  private clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
  }
}
