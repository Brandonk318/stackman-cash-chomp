import * as THREE from 'three';
import './styles.css';
import { resolveEquippedGear } from './data/gear';
import {
  RACE_CATEGORIES,
  TOTAL_RACE_COUNT,
  getCategoryById,
  getNextDeeperRaceAtStop,
  getNextMapRace,
  getRaceById,
  getRaceForStopAndCategory,
  getRacesForCategory,
  makeRaceId,
} from './data/raceCatalog';
import {
  ROUTE_STOPS,
  TOUR_BOARDS,
  getTourById,
} from './data/routes';
import { gameStore } from './data/store';
import { audioEngine } from './engine/AudioEngine';
import { GameEngine } from './engine/GameEngine';
import { createPegmanRig } from './engine/meshes';
import {
  multiplayerManager,
  type MultiplayerMember,
  type MultiplayerSnapshot,
} from './engine/MultiplayerManager';
import { GameHUD } from './ui/GameHUD';
import { CashChompMiniGame } from './ui/CashChompMiniGame';
import { ReplayOverlay } from './ui/ReplayOverlay';
import { WorkshopUI } from './ui/WorkshopUI';
import { WorldMapView, playStreetViewSwoop } from './ui/WorldMap';
import type {
  HudSnapshot,
  PlayerSaveData,
  RaceCategoryId,
  RouteStop,
  RunResult,
  SavedReplay,
} from './types';

type AppView = 'intro' | 'menu' | 'map' | 'workshop' | 'boards' | 'replays' | 'minigame' | 'race' | 'replay';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ordinalPlace(place: number): string {
  if (place === 1) return '1ST';
  if (place === 2) return '2ND';
  if (place === 3) return '3RD';
  return `${place}TH`;
}

function formatReplayTimestamp(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'RECENT';
  }
}

class NeonPegmanApp {
  private root: HTMLElement;
  private activeView: AppView = 'map';
  private returnViewFromReplay: 'map' | 'replays' = 'map';
  private activeRaceStop: RouteStop = getRaceById(gameStore.getState().currentStopId);
  private audioUnlocked = false;
  private isLaunchingSwoop = false;

  // Persistent Shell DOM
  private topNavEl!: HTMLElement;
  private stageEl!: HTMLElement;
  private navTabButtons = new Map<AppView, HTMLButtonElement>();
  private mpOpenBtn!: HTMLButtonElement;
  private mpModalEl!: HTMLDivElement;
  private mpCopyNotice = '';
  private replayCountBadgeEl!: HTMLSpanElement;
  private cashPillEl!: HTMLSpanElement;
  private statesPillEl!: HTMLSpanElement;
  private musicToggleBtn!: HTMLButtonElement;
  private sfxToggleBtn!: HTMLButtonElement;
  private bloomToggleBtn!: HTMLButtonElement;

  // View Instances
  private worldMap: WorldMapView | null = null;
  private workshop: WorkshopUI | null = null;
  private cashChomp: CashChompMiniGame | null = null;
  private gameCanvasWrapEl: HTMLDivElement | null = null;
  private gameEngine: GameEngine | null = null;
  private gameHud: GameHUD | null = null;
  private replayOverlay: ReplayOverlay | null = null;
  private pauseOverlayEl: HTMLDivElement | null = null;
  private introCleanup: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.syncAudioSettings(gameStore.getState());
    this.buildShell();
    this.bindGlobalEvents();

    gameStore.subscribe((state) => {
      this.syncNavStats(state);
      this.syncAudioSettings(state);
      multiplayerManager.updateLocalEquipped(state.equipped);
      if (this.activeView === 'map' && this.worldMap) {
        this.worldMap.update({
          records: state.records,
          currentStopId: state.currentStopId,
          activeTourId: state.activeTourId,
          activeCategoryId: state.activeCategoryId,
          freeRoamAllStates: state.freeRoamAllStates,
        });
      } else if (this.activeView === 'boards') {
        this.renderRaceBoardsView(state);
      } else if (this.activeView === 'replays') {
        this.renderReplaysView();
      }
      if (this.gameHud) {
        this.gameHud.setMusicEnabled(state.settings.musicEnabled);
      }
      if (this.gameEngine) {
        this.gameEngine.setBloomEnabled(state.settings.bloomEnabled);
      }
    });

    multiplayerManager.subscribe((snap) => {
      this.renderMultiplayerModal(snap);
      const count = snap.members.length;
      this.mpOpenBtn.textContent =
        snap.roomCode && count > 0 ? `🌐 LIVE (${count})` : '🌐 PLAY LIVE';
      this.mpOpenBtn.classList.toggle('active', Boolean(snap.roomCode));
    });

    multiplayerManager.onRaceStart((raceId, members) => {
      this.mpModalEl.classList.add('hidden');
      const stop = getRaceById(raceId);
      this.startRaceView(stop, members);
    });

    this.syncNavStats(gameStore.getState());
    this.switchView('intro');
    this.checkUrlMultiplayerInvite();
  }

  private buildShell(): void {
    this.root.innerHTML = '';

    // ── PERSISTENT TOP NAVIGATION BAR ───────────────────────────────────────
    this.topNavEl = document.createElement('header');
    this.topNavEl.className = 'top-nav';
    this.topNavEl.innerHTML = `
      <div class="brand-logo" role="button" tabindex="0" title="Return to USA & Mexico Map">
        <div class="flame-badge">🔥</div>
        <div class="brand-text">
          <span class="brand-title">STACKMAN</span>
          <span class="brand-sub">CASH CHOMP • USA &amp; MEXICO</span>
        </div>
      </div>

      <nav class="nav-tabs" aria-label="Main navigation">
        <button type="button" class="nav-tab active" data-view="map">
          <span>🗺️</span> <span class="tab-label-long">USA &amp; MEXICO</span> <span>MAP</span>
        </button>
        <button type="button" class="nav-tab" data-view="workshop">
          <span>🔥</span> <span class="tab-label-long">STACKMAN</span> <span>AVATAR STATION</span>
        </button>
        <button type="button" class="nav-tab" data-view="boards">
          <span>🏁</span> <span>RACE BOARDS</span>
        </button>
        <button type="button" class="nav-tab nav-tab-arcade" data-view="minigame" title="STACKMAN: CASH CHOMP Mini-Game">
          <span>💰</span> <span>CASH CHOMP</span>
        </button>
        <button type="button" class="nav-tab" data-view="replays">
          <span>🎬</span> <span>REPLAYS</span>
          <span class="tab-badge hidden" data-replay-badge>0</span>
        </button>
        <button type="button" class="nav-tab nav-tab-mp" data-mp-open title="Host or Join Live Shared-Link Multiplayer">
          🌐 PLAY LIVE
        </button>
      </nav>

      <div class="nav-stats">
        <span class="stat-pill cash-pill" data-cash-pill>💰 $1,200</span>
        <span class="stat-pill states-pill" data-states-pill>🏁 0 / 500 RACES</span>
        <div class="audio-controls">
          <button type="button" class="icon-toggle-btn" data-toggle="music" title="Toggle Synthwave Music">🎵</button>
          <button type="button" class="icon-toggle-btn" data-toggle="sfx" title="Toggle Arcade SFX">🔊</button>
          <button type="button" class="icon-toggle-btn" data-toggle="bloom" title="Toggle Neon Bloom">✨</button>
        </div>
      </div>
    `;

    const brandLogo = this.topNavEl.querySelector('.brand-logo') as HTMLElement;
    brandLogo.addEventListener('click', () => {
      this.ensureAudioUnlocked();
      audioEngine.playUiClick();
      this.switchView('menu');
    });

    this.topNavEl.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((btn) => {
      const view = btn.dataset.view as AppView;
      this.navTabButtons.set(view, btn);
      btn.addEventListener('click', () => {
        this.ensureAudioUnlocked();
        audioEngine.playUiClick();
        this.switchView(view);
      });
    });

    this.mpOpenBtn = this.topNavEl.querySelector('[data-mp-open]') as HTMLButtonElement;
    this.mpOpenBtn.addEventListener('click', () => {
      this.ensureAudioUnlocked();
      audioEngine.playUiClick();
      this.openMultiplayerModal();
    });

    this.replayCountBadgeEl = this.topNavEl.querySelector('[data-replay-badge]') as HTMLSpanElement;
    this.cashPillEl = this.topNavEl.querySelector('[data-cash-pill]') as HTMLSpanElement;
    this.statesPillEl = this.topNavEl.querySelector('[data-states-pill]') as HTMLSpanElement;
    this.musicToggleBtn = this.topNavEl.querySelector('[data-toggle="music"]') as HTMLButtonElement;
    this.sfxToggleBtn = this.topNavEl.querySelector('[data-toggle="sfx"]') as HTMLButtonElement;
    this.bloomToggleBtn = this.topNavEl.querySelector('[data-toggle="bloom"]') as HTMLButtonElement;

    this.musicToggleBtn.addEventListener('click', () => {
      this.ensureAudioUnlocked();
      const enabled = gameStore.toggleSetting('musicEnabled');
      audioEngine.setMusicEnabled(enabled);
      if (enabled) {
        audioEngine.setIntensity(this.activeView === 'race' ? 'race' : 'map');
        audioEngine.startMusic();
      }
      audioEngine.playUiClick();
    });

    this.sfxToggleBtn.addEventListener('click', () => {
      this.ensureAudioUnlocked();
      const enabled = gameStore.toggleSetting('sfxEnabled');
      audioEngine.setSfxEnabled(enabled);
      if (enabled) audioEngine.playUiClick();
    });

    this.bloomToggleBtn.addEventListener('click', () => {
      this.ensureAudioUnlocked();
      const enabled = gameStore.toggleSetting('bloomEnabled');
      if (this.gameEngine) this.gameEngine.setBloomEnabled(enabled);
      audioEngine.playUiClick();
    });

    // ── MAIN VIEW STAGE ──────────────────────────────────────────────────────
    this.stageEl = document.createElement('main');
    this.stageEl.className = 'app-stage';

    // ── SHARED-LINK LIVE MULTIPLAYER MODAL ───────────────────────────────────
    this.mpModalEl = document.createElement('div');
    this.mpModalEl.className = 'mp-modal-overlay hidden';
    this.mpModalEl.addEventListener('click', (ev) => {
      if (ev.target === this.mpModalEl) {
        this.mpModalEl.classList.add('hidden');
      }
    });

    this.root.appendChild(this.topNavEl);
    this.root.appendChild(this.stageEl);
    this.root.appendChild(this.mpModalEl);
  }

  private bindGlobalEvents(): void {
    const unlockOnce = () => this.ensureAudioUnlocked();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    window.addEventListener('keydown', (e) => {
      if (this.activeView === 'race' && this.gameEngine) {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          if (this.pauseOverlayEl) {
            e.preventDefault();
            this.toggleRacePause();
          }
        }
      } else if (this.activeView === 'replay') {
        if (e.key === 'Escape') {
          e.preventDefault();
          audioEngine.playUiClick();
          this.switchView(this.returnViewFromReplay);
        } else if (e.key === ' ') {
          e.preventDefault();
          this.gameEngine?.replayTogglePlay();
        }
      }
    });
  }

  private ensureAudioUnlocked(): void {
    audioEngine.unlock();
    if (!this.audioUnlocked) {
      this.audioUnlocked = true;
      const settings = gameStore.getState().settings;
      audioEngine.setSfxEnabled(settings.sfxEnabled);
      audioEngine.setMusicEnabled(settings.musicEnabled);
      if (settings.musicEnabled && this.activeView !== 'race' && this.activeView !== 'replay') {
        audioEngine.setIntensity('map');
        audioEngine.startMusic();
      }
    }
  }

  private syncAudioSettings(state: PlayerSaveData): void {
    audioEngine.setMusicEnabled(state.settings.musicEnabled);
    audioEngine.setSfxEnabled(state.settings.sfxEnabled);
  }

  private syncNavStats(state: PlayerSaveData): void {
    this.cashPillEl.textContent = `💰 $${state.cash.toLocaleString()}`;
    const completedRaces = gameStore.getCompletedRaceCount();
    this.statesPillEl.textContent = `🏁 ${completedRaces} / ${TOTAL_RACE_COUNT} RACES`;

    const replays = gameStore.getReplays();
    if (replays.length > 0) {
      this.replayCountBadgeEl.textContent = String(replays.length);
      this.replayCountBadgeEl.classList.remove('hidden');
    } else {
      this.replayCountBadgeEl.classList.add('hidden');
    }

    this.musicToggleBtn.classList.toggle('muted', !state.settings.musicEnabled);
    this.musicToggleBtn.textContent = state.settings.musicEnabled ? '🎵' : '🔇';

    this.sfxToggleBtn.classList.toggle('muted', !state.settings.sfxEnabled);
    this.sfxToggleBtn.textContent = state.settings.sfxEnabled ? '🔊' : '🔈';

    this.bloomToggleBtn.classList.toggle('off', !state.settings.bloomEnabled);
  }

  private teardownCurrentView(): void {
    if (this.worldMap) {
      this.worldMap.destroy();
      this.worldMap = null;
    }
    if (this.workshop) {
      this.workshop.dispose();
      this.workshop = null;
    }
    if (this.cashChomp) {
      this.cashChomp.dispose();
      this.cashChomp = null;
    }
    if (this.gameHud) {
      this.gameHud.dispose();
      this.gameHud = null;
    }
    if (this.introCleanup) {
      this.introCleanup();
      this.introCleanup = null;
    }
    if (this.replayOverlay) {
      this.replayOverlay.dispose();
      this.replayOverlay = null;
    }
    if (this.gameEngine) {
      this.gameEngine.stop();
      this.gameEngine.dispose();
      this.gameEngine = null;
    }
    this.pauseOverlayEl = null;
    this.gameCanvasWrapEl = null;
    this.stageEl.innerHTML = '';
  }

  private switchView(view: AppView): void {
    this.teardownCurrentView();
    this.activeView = view;

    const isFullscreen3D = view === 'race' || view === 'replay' || view === 'menu' || view === 'intro';
    this.topNavEl.classList.toggle('hidden', isFullscreen3D);
    this.stageEl.classList.toggle('fullscreen', isFullscreen3D);

    this.navTabButtons.forEach((btn, key) => {
      btn.classList.toggle('active', key === view);
    });

    const state = gameStore.getState();

    if (!isFullscreen3D && state.settings.musicEnabled && this.audioUnlocked) {
      audioEngine.setIntensity(view === 'minigame' ? 'race' : 'map');
      audioEngine.startMusic();
    }

    if (view === 'intro') {
      this.mountIntroAttractView(state);
    } else if (view === 'menu') {
      this.mountOpeningMenuView(state);
    } else if (view === 'map') {
      this.mountMapView(state);
    } else if (view === 'workshop') {
      this.mountWorkshopView();
    } else if (view === 'boards') {
      this.renderRaceBoardsView(state);
    } else if (view === 'minigame') {
      this.mountCashChompView();
    } else if (view === 'replays') {
      this.renderReplaysView();
    }
  }

  private mountIntroAttractView(state: PlayerSaveData): void {
    const wrap = document.createElement('div');
    wrap.className = 'intro-attract-screen';
    wrap.innerHTML = `
      <div class="intro-attract-canvas-wrap" data-intro-canvas></div>
      <div class="intro-attract-hud">
        <div class="intro-attract-top">
          <div class="intro-live-pill">⚡ LIVE HIGHWAY PREVIEW • 240 KM/H</div>
          <button type="button" class="intro-skip-btn" data-intro-skip>SKIP ⏭</button>
        </div>
        <div class="intro-attract-bottom">
          <div class="intro-attract-title">STACKMAN</div>
          <div class="intro-attract-sub">CASH CHOMP • LOADING MENU...</div>
        </div>
      </div>
    `;
    this.stageEl.appendChild(wrap);

    const host = wrap.querySelector<HTMLDivElement>('[data-intro-canvas]')!;
    const width = Math.max(300, host.clientWidth || window.innerWidth);
    const height = Math.max(240, host.clientHeight || window.innerHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0624');
    scene.fog = new THREE.FogExp2(0x1b0b3d, 0.014);

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 180);
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    scene.add(new THREE.HemisphereLight(0x00f5ff, 0xff2a85, 0.95));
    const dir = new THREE.DirectionalLight(0xfff5e4, 1.4);
    dir.position.set(10, 22, 14);
    scene.add(dir);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 220),
      new THREE.MeshStandardMaterial({ color: 0x0b1024, roughness: 0.75, metalness: 0.2 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -70);
    scene.add(road);

    const stripeMatA = new THREE.MeshBasicMaterial({ color: 0x00f5ff });
    const stripeMatB = new THREE.MeshBasicMaterial({ color: 0xff1f8f });
    const dashes: THREE.Mesh[] = [];
    for (let i = 0; i < 18; i++) {
      for (const lx of [-2.4, 2.4]) {
        const d = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 3.2), stripeMatA);
        d.position.set(lx, 0.03, 10 - i * 8);
        scene.add(d);
        dashes.push(d);
      }
    }
    const arches: THREE.Group[] = [];
    const archGeo = new THREE.TorusGeometry(9.2, 0.22, 6, 24, Math.PI);
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const m = new THREE.Mesh(archGeo, i % 2 === 0 ? stripeMatA : stripeMatB);
      g.add(m);
      g.position.set(0, 0, -i * 18);
      scene.add(g);
      arches.push(g);
    }

    const resolved = resolveEquippedGear(state.equipped);
    const rig = createPegmanRig(resolved);
    scene.add(rig.group);

    let rafId = 0;
    let finished = false;
    const tStart = performance.now();
    const INTRO_DURATION = 3.2;

    const triggerFlashToMenu = () => {
      if (finished) return;
      finished = true;
      const flash = document.createElement('div');
      flash.className = 'intro-flash-overlay';
      document.body.appendChild(flash);
      requestAnimationFrame(() => flash.classList.add('flash-on'));
      window.setTimeout(() => {
        if (this.activeView === 'intro') {
          this.switchView('menu');
        }
        flash.classList.remove('flash-on');
        window.setTimeout(() => flash.remove(), 280);
      }, 220);
    };

    const onSkip = (ev: Event) => {
      ev.stopPropagation();
      this.ensureAudioUnlocked();
      triggerFlashToMenu();
    };
    wrap.addEventListener('click', onSkip);
    wrap.querySelector('[data-intro-skip]')?.addEventListener('click', onSkip);

    const onResize = () => {
      const w = Math.max(200, host.clientWidth || window.innerWidth);
      const h = Math.max(200, host.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    const animate = (now: number) => {
      if (finished) return;
      rafId = requestAnimationFrame(animate);
      const t = (now - tStart) / 1000;
      const dt = 0.016;

      const px = Math.sin(t * 2.2) * 2.8;
      const lean = Math.cos(t * 2.2) * 0.65;
      const py = t > 1.7 && t < 2.5 ? Math.sin(((t - 1.7) / 0.8) * Math.PI) * 2.4 : 0;
      rig.group.position.set(px, py, 0);
      rig.update({
        dt,
        time: t,
        speedRatio: 1.15,
        leanX: lean,
        airborne: py > 0.1,
        animType: py > 0.2 ? 'frontflip' : 'surf',
        animProgress: py > 0.2 ? (t - 1.7) / 0.8 : 0,
        flameBoost: 1.8,
        boardVisible: true,
        wallTilt: 0,
      });

      const spd = 56 * dt;
      for (const d of dashes) {
        d.position.z += spd;
        if (d.position.z > 16) d.position.z -= 144;
      }
      for (const a of arches) {
        a.position.z += spd;
        if (a.position.z > 14) a.position.z -= 144;
      }

      const p = Math.min(1, t / 2.2);
      const angle = THREE.MathUtils.lerp(2.65, 0.12, p * p * (3 - 2 * p));
      const dist = THREE.MathUtils.lerp(5.2, 7.2, p);
      camera.position.set(px * 0.55 + Math.sin(angle) * dist, 2.3 + p * 1.4, Math.cos(angle) * dist);
      camera.lookAt(px * 0.7, py + 1.35, -6 * p);

      renderer.render(scene, camera);

      if (t >= INTRO_DURATION) {
        triggerFlashToMenu();
      }
    };
    rafId = requestAnimationFrame(animate);

    this.introCleanup = () => {
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      rig.dispose();
      renderer.dispose();
    };
  }

  private mountOpeningMenuView(state: PlayerSaveData): void {
    const stop = getRaceById(state.currentStopId) ?? ROUTE_STOPS[0];
    const raceNum = stop.raceNumber ?? 1;
    const completedCount = Object.keys(state.records).length;
    const panel = document.createElement('div');
    panel.className = 'opening-menu-screen';
    panel.innerHTML = `
      <div class="opening-menu-bg-grid"></div>
      <div class="opening-menu-topbar">
        <div class="opening-stat-pill">💰 $${state.cash.toLocaleString()}</div>
        <div class="opening-stat-pill">🪧 ${state.surfboardStock} BOARDS</div>
        <div class="opening-stat-pill">🏁 ${completedCount}/500 RACES</div>
        <button type="button" class="opening-audio-btn" data-menu-music title="Toggle Music">${state.settings.musicEnabled ? '🎵 ON' : '🎵 OFF'}</button>
      </div>

      <div class="opening-menu-hero">
        <div class="opening-badge">🔥 500-RACE NEON HIGHWAY RUNNER &amp; ARCADE</div>
        <h1 class="opening-title">STACKMAN</h1>
        <div class="opening-subtitle">CASH CHOMP</div>
        <p class="opening-tagline">
          Wall-Run 10 Diverse Towers • Hop Subway Buses • 5 Biomes • K-Pop × Highway Classics
        </p>

        <button type="button" class="opening-play-btn" data-menu-act="play">
          🚀 PLAY NOW • RACE #${raceNum} (${escapeHtml(stop.city.toUpperCase())})
        </button>

        <div class="opening-menu-grid">
          <button type="button" class="opening-card-btn" data-menu-act="map">
            <span class="opening-card-ico">🗺️</span>
            <span class="opening-card-label">WORLD MAP</span>
            <span class="opening-card-sub">500 USA &amp; Mexico Races</span>
          </button>
          <button type="button" class="opening-card-btn opening-card-accent" data-menu-act="workshop">
            <span class="opening-card-ico">✨</span>
            <span class="opening-card-label">AVATAR STATION</span>
            <span class="opening-card-sub">12 Characters • 4 Body Types</span>
          </button>
          <button type="button" class="opening-card-btn" data-menu-act="minigame">
            <span class="opening-card-ico">👾</span>
            <span class="opening-card-label">CASH CHOMP</span>
            <span class="opening-card-sub">Bonus Arcade Mini-Game</span>
          </button>
          <button type="button" class="opening-card-btn" data-menu-act="replays">
            <span class="opening-card-ico">🎬</span>
            <span class="opening-card-label">REPLAY STUDIO</span>
            <span class="opening-card-sub">Slow-Mo Highlights</span>
          </button>
        </div>

        <div class="opening-secondary-row">
          <button type="button" class="opening-sec-btn" data-menu-act="boards">🏆 RACE BOARDS</button>
          <button type="button" class="opening-sec-btn" data-menu-act="live">🌐 PLAY LIVE</button>
          <button type="button" class="opening-sec-btn" data-menu-act="controls">🎮 CONTROLS</button>
        </div>

        <div class="opening-controls-drawer hidden" data-controls-drawer>
          <div><strong>⬅️ ➡️ / Swipe L-R:</strong> Switch 1 Lane (1-Foot Slide on Foot)</div>
          <div><strong>⬆️ / Space / Swipe Up:</strong> Jump &amp; Air Tricks</div>
          <div><strong>⬇️ / Swipe Down:</strong> Mid-Air Fast Drop &amp; Roll / Slide</div>
          <div><strong>Double-Tap / B:</strong> Surfboard Shield</div>
          <div><strong>X / F:</strong> Throw Ahead • <strong>C / V:</strong> Drop Behind</div>
        </div>

        <footer class="opening-legal-footer">
          <span>© 2027 STACKMAN</span>
          <span>•</span>
          <button type="button" class="opening-legal-link" data-menu-legal="privacy">Privacy</button>
          <span>•</span>
          <button type="button" class="opening-legal-link" data-menu-legal="terms">Terms</button>
        </footer>
        <div class="opening-legal-drawer hidden" data-legal-drawer></div>
      </div>
    `;

    panel.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement;
      const musicBtn = target.closest<HTMLButtonElement>('[data-menu-music]');
      if (musicBtn) {
        this.ensureAudioUnlocked();
        const next = gameStore.toggleSetting('musicEnabled');
        musicBtn.textContent = next ? '🎵 ON' : '🎵 OFF';
        audioEngine.playUiClick();
        return;
      }
      const legalBtn = target.closest<HTMLButtonElement>('[data-menu-legal]');
      if (legalBtn) {
        const drawer = panel.querySelector<HTMLDivElement>('[data-legal-drawer]');
        if (drawer) {
          const kind = legalBtn.dataset.menuLegal;
          const isSame = !drawer.classList.contains('hidden') && drawer.dataset.active === kind;
          if (isSame) {
            drawer.classList.add('hidden');
          } else {
            drawer.dataset.active = kind || '';
            drawer.innerHTML =
              kind === 'privacy'
                ? '<strong>Privacy Notice:</strong> STACKMAN stores your game progress, custom avatars, and replays locally on your device. No personal data is collected or sold.'
                : '<strong>Terms of Use:</strong> STACKMAN: CASH CHOMP is provided for personal entertainment. All original game artwork, audio, and code are © 2027 STACKMAN.';
            drawer.classList.remove('hidden');
          }
        }
        return;
      }
      const actBtn = target.closest<HTMLButtonElement>('[data-menu-act]');
      if (!actBtn) return;
      this.ensureAudioUnlocked();
      audioEngine.playUiClick();
      const act = actBtn.dataset.menuAct;
      if (act === 'play') {
        this.startRaceView(stop);
      } else if (act === 'map') {
        this.switchView('map');
      } else if (act === 'workshop') {
        this.switchView('workshop');
      } else if (act === 'minigame') {
        this.switchView('minigame');
      } else if (act === 'replays') {
        this.switchView('replays');
      } else if (act === 'boards') {
        this.switchView('boards');
      } else if (act === 'live') {
        this.mpModalEl.classList.remove('hidden');
        this.renderMultiplayerModal(multiplayerManager.getSnapshot());
      } else if (act === 'controls') {
        panel.querySelector('[data-controls-drawer]')?.classList.toggle('hidden');
      }
    });

    this.stageEl.appendChild(panel);
  }

  private mountCashChompView(): void {
    const panel = document.createElement('div');
    panel.className = 'view-panel';
    this.stageEl.appendChild(panel);
    this.cashChomp = new CashChompMiniGame(panel, {
      onBackToMap: () => this.switchView('map'),
      onOpenWorkshop: () => this.switchView('workshop'),
    });
  }

  // =========================================================================
  // 1. INTERACTIVE USA & MEXICO MAP VIEW
  // =========================================================================

  private mountMapView(state: PlayerSaveData): void {
    const panel = document.createElement('div');
    panel.className = 'view-panel';
    this.stageEl.appendChild(panel);

    this.worldMap = new WorldMapView(
      panel,
      {
        stops: ROUTE_STOPS,
        tours: TOUR_BOARDS,
        records: state.records,
        currentStopId: state.currentStopId,
        activeTourId: state.activeTourId,
        activeCategoryId: state.activeCategoryId,
        freeRoamAllStates: state.freeRoamAllStates,
      },
      {
        onSelectStop: (stopId) => {
          this.ensureAudioUnlocked();
          audioEngine.playUiClick();
          gameStore.setCurrentStop(stopId);
        },
        onLaunchStop: (raceId) => {
          this.launchStopWithSwoop(raceId, true);
        },
        onSelectTour: (tourId) => {
          this.ensureAudioUnlocked();
          audioEngine.playUiClick();
          gameStore.setActiveTour(tourId);
        },
        onSelectCategory: (categoryId) => {
          this.ensureAudioUnlocked();
          audioEngine.playUiClick();
          gameStore.setActiveCategory(categoryId);
        },
        onToggleFreeRoam: () => {
          this.ensureAudioUnlocked();
          audioEngine.playUiClick();
          gameStore.toggleFreeRoam();
        },
      },
    );
  }

  private launchStopWithSwoop(raceId: string, useMapInstance: boolean): void {
    if (this.isLaunchingSwoop) return;
    this.isLaunchingSwoop = true;
    this.ensureAudioUnlocked();
    audioEngine.playMegaRamp();

    const stop = getRaceById(raceId);
    gameStore.setCurrentStop(stop.id);

    const startRace = () => {
      this.isLaunchingSwoop = false;
      this.startRaceView(stop);
    };

    if (useMapInstance && this.worldMap) {
      this.worldMap.playStreetViewSwoop(stop, startRace);
    } else {
      playStreetViewSwoop(stop, startRace);
    }
  }

  // =========================================================================
  // 2. LIVE 3D PEGMAN WORKSHOP VIEW
  // =========================================================================

  private mountWorkshopView(): void {
    const panel = document.createElement('div');
    panel.className = 'view-panel';
    this.stageEl.appendChild(panel);
    this.workshop = new WorkshopUI(panel);
  }

  // =========================================================================
  // 3. CROSS-COUNTRY RACE BOARDS GALLERY VIEW
  // =========================================================================

  private renderRaceBoardsView(state: PlayerSaveData): void {
    const breakdown = gameStore.getConqueredBreakdown();
    const activeCat = getCategoryById(state.activeCategoryId);

    // 1. All 9 Color-Palette Race Circuits (60 × 8 + 20 Apex = 500 Races!)
    const circuitsHtml = RACE_CATEGORIES.map((cat) => {
      const prog = gameStore.getCategoryProgress(cat.id);
      const pct = Math.round((prog.completed / Math.max(1, prog.total)) * 100);
      const isSelected = cat.id === state.activeCategoryId;
      const catRaces = getRacesForCategory(cat.id);
      const nextRace =
        catRaces.find((r) => !state.records[r.id]?.completed) ?? catRaces[0];

      return `
        <article class="circuit-card ${isSelected ? 'active' : ''}" style="--circuit-accent:${cat.badgeColor}">
          <div class="circuit-card-banner" style="background:linear-gradient(90deg,${cat.palette.skyHorizon},${cat.palette.neonPrimary},${cat.palette.neonSecondary})"></div>
          <div class="circuit-card-head">
            <div>
              <div class="board-card-kicker mono">TIER ${cat.tier} • ${prog.completed}/${prog.total} RACES (${pct}%)</div>
              <h3 class="circuit-card-title">${cat.emoji} ${escapeHtml(cat.name)}</h3>
            </div>
            <span class="board-bonus-pill mono">${cat.cashMult.toFixed(1)}× $</span>
          </div>
          <p class="circuit-card-sub">${escapeHtml(cat.subtitle)}</p>
          <div class="circuit-card-meta mono">
            <span>🎨 ${escapeHtml(cat.paletteLabel)}</span>
            <span>⚡ ${Math.round(cat.speedMult * 100)}% SPD</span>
          </div>
          <div class="board-progress-track">
            <div class="board-progress-fill" style="width:${pct}%;background:linear-gradient(90deg,${cat.palette.neonPrimary},${cat.palette.neonSecondary});"></div>
          </div>
          <div class="circuit-card-actions">
            <button type="button" class="results-btn" data-select-cat="${escapeHtml(cat.id)}">
              ${isSelected ? '✓ ACTIVE' : '🗺️ MAP VIEW'}
            </button>
            <button type="button" class="results-btn board-launch-btn" data-launch-stop="${escapeHtml(nextRace.id)}">
              🚀 RACE #${nextRace.raceNumber} (${escapeHtml(nextRace.code)})
            </button>
          </div>
        </article>
      `;
    }).join('');

    // 2. All 6 Cross-Country Tour Boards (scoped to the active Color-Palette Circuit!)
    const cardsHtml = TOUR_BOARDS.map((tour) => {
      const progress = gameStore.getTourProgress(tour.id, state.activeCategoryId);
      const pct = Math.round((progress.completed / Math.max(1, progress.total)) * 100);
      const isActive = state.activeTourId === tour.id;

      const resolvedTourRaces = tour.stopIds
        .map((id) => getRaceForStopAndCategory(id, state.activeCategoryId))
        .filter((r): r is RouteStop => Boolean(r));
      const nextRace =
        resolvedTourRaces.find((r) => !state.records[r.id]?.completed) ??
        resolvedTourRaces[0] ??
        getRaceById(tour.stopIds[0]);

      const chipsHtml = tour.stopIds
        .map((id) => {
          const race = getRaceForStopAndCategory(id, state.activeCategoryId);
          if (!race) return '';
          const done = Boolean(state.records[race.id]?.completed);
          const isCurrent = state.currentStopId === id;
          return `
            <button
              type="button"
              class="tour-stop-chip ${done ? 'completed' : ''} ${isCurrent ? 'current' : ''}"
              data-jump-stop="${escapeHtml(race.id)}"
              data-tour-id="${escapeHtml(tour.id)}"
              title="Race #${race.raceNumber}/500 • ${escapeHtml(race.name)} (${escapeHtml(race.city)} • ${escapeHtml(activeCat.name)})"
            >
              ${done ? '✓' : ''} ${escapeHtml(race.code)}
            </button>
          `;
        })
        .join('');

      return `
        <article class="board-card ${isActive ? 'active-board' : ''}" style="--board-accent:${tour.badgeColor}">
          <div class="board-card-head">
            <div>
              <div class="board-card-kicker mono">${activeCat.emoji} ${escapeHtml(activeCat.shortName.toUpperCase())} • ${progress.completed} / ${progress.total} RACES • ${pct}%</div>
              <h3 class="board-card-title">${escapeHtml(tour.name)}</h3>
              <p class="board-card-sub">${escapeHtml(tour.subtitle)}</p>
            </div>
            <span class="board-bonus-pill mono">+$${tour.bonusCash.toLocaleString()} BONUS</span>
          </div>

          <div class="board-progress-track">
            <div class="board-progress-fill" style="width:${pct}%;background:${tour.badgeColor};box-shadow:0 0 12px ${tour.badgeColor};"></div>
          </div>

          <div class="board-chips-wrap">
            ${chipsHtml}
          </div>

          <div class="board-card-actions">
            <button type="button" class="results-btn" data-select-tour="${escapeHtml(tour.id)}">
              ${isActive ? '✓ ACTIVE ON MAP' : '🗺️ SHOW ON MAP'}
            </button>
            <button type="button" class="results-btn board-launch-btn" data-launch-stop="${escapeHtml(nextRace.id)}" data-tour-id="${escapeHtml(tour.id)}">
              🚀 RACE #${nextRace.raceNumber} • ${escapeHtml(nextRace.code)}
            </button>
          </div>
        </article>
      `;
    }).join('');

    this.stageEl.innerHTML = `
      <div class="gallery-view">
        <div class="gallery-header">
          <div>
            <h1 class="gallery-title display-font">🏁 500-RACE CIRCUIT &amp; TOUR BOARDS</h1>
            <p class="gallery-sub">
              9 Color-Palette Circuits across 60 USA &amp; Mexico locations (14 distinct 3D sceneries) — follow the map deeper from Sunset Cruiser to Continental Apex!
            </p>
          </div>
          <div class="gallery-summary-pills">
            <span class="stat-pill states-pill">🏁 ${breakdown.racesCompleted} / ${breakdown.racesTotal} RACES</span>
            <span class="stat-pill cash-pill">🇺🇸 ${breakdown.usa}/50 • 🇲🇽 ${breakdown.mexico}/10</span>
          </div>
        </div>

        <h2 class="circuits-section-title display-font">🎨 9 COLOR-PALETTE CIRCUITS (500 UNIQUE RACES)</h2>
        <div class="circuits-grid">
          ${circuitsHtml}
        </div>

        <h2 class="circuits-section-title display-font">🛣️ CROSS-COUNTRY TOUR BOARDS (${activeCat.emoji} ${escapeHtml(activeCat.name.toUpperCase())})</h2>
        <div class="boards-grid">
          ${cardsHtml}
        </div>
      </div>
    `;

    this.stageEl.querySelectorAll<HTMLButtonElement>('[data-select-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.ensureAudioUnlocked();
        audioEngine.playUiClick();
        const catId = btn.dataset.selectCat as RaceCategoryId;
        if (catId) {
          gameStore.setActiveCategory(catId);
          this.switchView('map');
        }
      });
    });

    this.stageEl.querySelectorAll<HTMLButtonElement>('[data-select-tour]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.ensureAudioUnlocked();
        audioEngine.playUiClick();
        const tourId = btn.dataset.selectTour!;
        gameStore.setActiveTour(tourId);
        this.switchView('map');
      });
    });

    this.stageEl.querySelectorAll<HTMLButtonElement>('[data-launch-stop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raceId = btn.dataset.launchStop!;
        const tourId = btn.dataset.tourId;
        if (tourId) gameStore.setActiveTour(tourId);
        this.launchStopWithSwoop(raceId, false);
      });
    });

    this.stageEl.querySelectorAll<HTMLButtonElement>('[data-jump-stop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raceId = btn.dataset.jumpStop!;
        const tourId = btn.dataset.tourId;
        if (tourId) gameStore.setActiveTour(tourId);
        this.launchStopWithSwoop(raceId, false);
      });
    });
  }

  // =========================================================================
  // 4. SAVED SLOW-MO REPLAYS GALLERY VIEW
  // =========================================================================

  private renderReplaysView(): void {
    const replays = gameStore.getReplays();

    if (replays.length === 0) {
      this.stageEl.innerHTML = `
        <div class="gallery-view">
          <div class="gallery-header">
            <div>
              <h1 class="gallery-title display-font">🎬 SLOW-MO REPLAY STUDIO</h1>
              <p class="gallery-sub">Every completed state run is automatically recorded with cinema camera angles &amp; highlight scrubbing!</p>
            </div>
          </div>
          <div class="empty-state-card glass-panel">
            <div class="empty-state-icon">🎥</div>
            <h2 class="display-font">NO REPLAYS RECORDED YET</h2>
            <p>Drop Stackman onto any US state or Mexican highway, pull off flaming-hair air tricks, and cross the finish line to unlock Slow-Mo Replays!</p>
            <button type="button" class="btn-drop-pegman empty-state-cta" data-go-map>
              🗺️ GO TO USA &amp; MEXICO MAP
            </button>
          </div>
        </div>
      `;
      this.stageEl.querySelector('[data-go-map]')?.addEventListener('click', () => {
        this.ensureAudioUnlocked();
        audioEngine.playUiClick();
        this.switchView('map');
      });
      return;
    }

    const cardsHtml = replays
      .map((replay) => {
        const stop = getRaceById(replay.stopId);
        const gear = resolveEquippedGear(replay.equipped);
        const duration = replay.frames[replay.frames.length - 1]?.t ?? 0;

        return `
          <article class="replay-card">
            <div class="replay-card-head">
              <div>
                <div class="board-card-kicker mono">RACE #${stop.raceNumber ?? 1}/500 • ${escapeHtml(stop.categoryEmoji ?? '🌅')} ${escapeHtml(stop.categoryName ?? 'Sunset')} • ${formatReplayTimestamp(replay.timestamp)}</div>
                <h3 class="board-card-title">${escapeHtml(replay.stopName)}</h3>
              </div>
              <span class="replay-place-badge mono">${ordinalPlace(replay.place)}</span>
            </div>

            <div class="replay-card-meta mono">
              <span>🏆 SCORE ${replay.score.toLocaleString()}</span>
              <span>⏱ ${duration.toFixed(1)}s</span>
              <span>🎞 ${replay.frames.length} FRAMES</span>
            </div>

            <div class="replay-card-gear">
              <span>🚦 ${escapeHtml(gear.board.name)}</span>
              <span>${gear.hair.isFlaming ? '🔥' : '✨'} ${escapeHtml(gear.hair.name)}</span>
            </div>

            <button type="button" class="results-btn replay" data-watch-replay="${escapeHtml(replay.id)}">
              🎬 WATCH SLOW-MO REPLAY
            </button>
          </article>
        `;
      })
      .join('');

    this.stageEl.innerHTML = `
      <div class="gallery-view">
        <div class="gallery-header">
          <div>
            <h1 class="gallery-title display-font">🎬 SLOW-MO REPLAY STUDIO</h1>
            <p class="gallery-sub">Relive your cleanest Snatch &amp; Grab heists and blazing air-trick combos in 0.25x–2x cinema slow-motion.</p>
          </div>
          <span class="stat-pill cash-pill">🎞 ${replays.length} SAVED RUNS</span>
        </div>
        <div class="replays-grid">
          ${cardsHtml}
        </div>
      </div>
    `;

    this.stageEl.querySelectorAll<HTMLButtonElement>('[data-watch-replay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.watchReplay;
        const found = replays.find((r) => r.id === id);
        if (found) {
          this.ensureAudioUnlocked();
          audioEngine.playUiClick();
          this.returnViewFromReplay = 'replays';
          this.startReplayView(found);
        }
      });
    });
  }

  // =========================================================================
  // 5. FULL-SCREEN 3D RACE VIEW
  // =========================================================================

  private startRaceView(stop: RouteStop, remoteMembers?: MultiplayerMember[]): void {
    this.teardownCurrentView();
    this.activeView = 'race';
    this.activeRaceStop = stop;
    this.topNavEl.classList.add('hidden');
    this.stageEl.classList.add('fullscreen');

    const wrap = document.createElement('div');
    wrap.className = 'game-canvas-wrap';
    this.stageEl.appendChild(wrap);
    this.gameCanvasWrapEl = wrap;

    const engineHost = document.createElement('div');
    engineHost.className = 'game-engine-host';
    wrap.appendChild(engineHost);

    const state = gameStore.getState();

    this.gameEngine = new GameEngine(engineHost, {
      onHudUpdate: (snapshot: HudSnapshot) => {
        this.gameHud?.update(snapshot);
      },
      onRunComplete: (result: RunResult) => {
        const recordMeta = gameStore.recordRunResult(result);
        const nextStop = this.resolveNextStop(result.stop);
        const deeperRace = getNextDeeperRaceAtStop(result.stop.id);
        this.gameHud?.showResults(result, {
          isNewBestScore: recordMeta.isNewBestScore,
          isNewConquest: recordMeta.isNewConquest,
          tourBonusAwarded: recordMeta.tourBonusAwarded,
          nextStopLabel: nextStop
            ? `#${nextStop.raceNumber ?? 1} ${nextStop.name} (${nextStop.categoryEmoji ?? ''}${nextStop.code})`
            : null,
          nextDeeperLabel: deeperRace
            ? `${deeperRace.categoryEmoji ?? '🔥'} ${deeperRace.categoryName} (#${deeperRace.raceNumber})`
            : null,
        });
      },
    });

    this.gameHud = new GameHUD(wrap, {
      onPauseToggle: () => this.toggleRacePause(),
      onExitToMap: () => {
        audioEngine.playUiClick();
        this.switchView('map');
      },
      onToggleMusic: () => {
        this.ensureAudioUnlocked();
        const enabled = gameStore.toggleSetting('musicEnabled');
        audioEngine.setMusicEnabled(enabled);
        if (enabled) {
          audioEngine.setIntensity('race');
          audioEngine.startMusic();
        }
        this.gameHud?.setMusicEnabled(enabled);
        audioEngine.playUiClick();
      },
      onJump: () => this.gameEngine?.triggerJump(),
      onDeployBoard: () => this.gameEngine?.triggerBoardDeploy(),
      onUseItem: (dir) => this.gameEngine?.triggerUseItem(dir),
      onAcceptContinue: () => this.gameEngine?.acceptContinue(),
      onDeclineContinue: () => this.gameEngine?.declineContinue(),
      onTrickDir: (dir) => this.gameEngine?.triggerTrickDir(dir),
      onShortcut: (key) => this.gameEngine?.triggerShortcut(key),
      onSnatch: () => this.gameEngine?.triggerSnatch(),
      onSteer: (dir) => this.gameEngine?.setSteerInput(dir),
      onWatchReplay: (replay) => {
        audioEngine.playUiClick();
        this.returnViewFromReplay = 'map';
        this.startReplayView(replay);
      },
      onNextStop: () => {
        const nextStop = this.resolveNextStop(this.activeRaceStop);
        if (nextStop) {
          this.launchStopWithSwoop(nextStop.id, false);
        } else {
          this.switchView('map');
        }
      },
      onNextDeeperTier: () => {
        const deeper = getNextDeeperRaceAtStop(this.activeRaceStop.id);
        if (deeper) {
          this.launchStopWithSwoop(deeper.id, false);
        } else {
          this.switchView('map');
        }
      },
      onOpenWorkshop: () => {
        audioEngine.playUiClick();
        this.switchView('workshop');
      },
      onRestartRun: () => {
        audioEngine.playUiClick();
        this.startRaceView(this.activeRaceStop, remoteMembers);
      },
    });

    this.gameHud.setMusicEnabled(state.settings.musicEnabled);

    // Pause Menu Overlay
    const pauseOverlay = document.createElement('div');
    pauseOverlay.className = 'pause-overlay hidden';
    pauseOverlay.innerHTML = `
      <div class="pause-card glass-panel">
        <div class="results-kicker mono">RACE #${stop.raceNumber ?? 1}/500 • ${escapeHtml(stop.categoryEmoji ?? '🌅')} ${escapeHtml((stop.categoryName ?? 'Sunset').toUpperCase())} • ${escapeHtml(stop.highway)}</div>
        <h2 class="display-font pause-title">⏸ PAUSED</h2>
        <div class="pause-actions">
          <button type="button" class="results-btn primary" data-pause-act="resume">▶ RESUME RACE</button>
          <button type="button" class="results-btn" data-pause-act="restart">🔄 RESTART STOP</button>
          <button type="button" class="results-btn" data-pause-act="workshop">🔥 STACKMAN AVATAR STATION</button>
          <button type="button" class="results-btn results-btn-wide" data-pause-act="map">🗺️ EXIT TO USA &amp; MEXICO MAP</button>
        </div>
      </div>
    `;
    pauseOverlay.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-pause-act]');
      if (!btn) return;
      const act = btn.dataset.pauseAct;
      audioEngine.playUiClick();
      if (act === 'resume') {
        this.toggleRacePause(false);
      } else if (act === 'restart') {
        this.startRaceView(this.activeRaceStop, remoteMembers);
      } else if (act === 'workshop') {
        this.switchView('workshop');
      } else if (act === 'map') {
        this.switchView('map');
      }
    });
    wrap.appendChild(pauseOverlay);
    this.pauseOverlayEl = pauseOverlay;

    if (state.settings.musicEnabled) {
      audioEngine.setIntensity('race');
      audioEngine.startMusic();
    }

    const activeMembers =
      remoteMembers ??
      (multiplayerManager.isActiveSession() ? multiplayerManager.getSnapshot().members : undefined);
    this.gameEngine.startRun(stop, state.equipped, state.settings.bloomEnabled, activeMembers);
  }

  // =========================================================================
  // 5b. SHARED-LINK LIVE MULTIPLAYER LOBBY (WebRTC P2P + Multi-Tab Sync!)
  // =========================================================================

  private checkUrlMultiplayerInvite(): void {
    try {
      const params = new URLSearchParams(window.location.search);
      const room = params.get('room');
      const race = params.get('race');
      if (room && room.trim().length >= 3) {
        const state = gameStore.getState();
        multiplayerManager.joinRoom(room, race, state.equipped);
        this.openMultiplayerModal();
      }
    } catch {
      // Ignore URL parse errors
    }
  }

  private openMultiplayerModal(): void {
    this.mpModalEl.classList.remove('hidden');
    this.renderMultiplayerModal(multiplayerManager.getSnapshot());
  }

  private renderMultiplayerModal(snap: MultiplayerSnapshot): void {
    const state = gameStore.getState();
    const currentRace = getRaceById(
      snap.raceId ?? makeRaceId(state.currentStopId, state.activeCategoryId)
    );
    const inRoom = Boolean(snap.roomCode);

    const rosterHtml = snap.members
      .map(
        (m) => `
          <div class="mp-member-row">
            <span class="mp-member-name">${m.isHost ? '👑' : '🔥'} ${escapeHtml(m.name)}</span>
            <span class="mp-member-tag">${m.playerId === snap.localPlayerId ? 'YOU' : m.isHost ? 'HOST' : 'LIVE PEER'}</span>
          </div>
        `
      )
      .join('');

    this.mpModalEl.innerHTML = `
      <div class="mp-card glass-panel">
        <div class="mp-header">
          <div>
            <div class="results-kicker mono">🌐 SHARED-LINK LIVE MULTIPLAYER</div>
            <h2 class="display-font mp-title">RACE FRIENDS VIA LINK</h2>
          </div>
          <button type="button" class="mp-close-btn" data-mp-act="close" aria-label="Close">✕</button>
        </div>

        <div class="mp-name-row">
          <label class="mp-label">YOUR RACER NAME</label>
          <input type="text" class="mp-input" maxlength="14" value="${escapeHtml(snap.localPlayerName)}" data-mp-name />
        </div>

        ${
          !inRoom
            ? `
          <div class="mp-box">
            <div class="mp-box-title">HOST A LIVE ROOM</div>
            <div class="mp-box-sub">Selected Track: <strong>#${currentRace.raceNumber ?? 1} ${escapeHtml(currentRace.city)}, ${escapeHtml(currentRace.code)}</strong> (${escapeHtml(currentRace.categoryName ?? 'Sunset')})</div>
            <button type="button" class="results-btn primary results-btn-wide" data-mp-act="host">🚀 CREATE SHAREABLE RACE LINK</button>
          </div>

          <div class="mp-divider">OR JOIN A FRIEND'S ROOM CODE</div>

          <div class="mp-join-row">
            <input type="text" class="mp-input mono" placeholder="BLAZE-XXXX" data-mp-code />
            <button type="button" class="results-btn" data-mp-act="join">🔗 JOIN</button>
          </div>
        `
            : `
          <div class="mp-box active">
            <div class="mp-room-head">
              <span class="mp-room-pill mono">ROOM: ${escapeHtml(snap.roomCode ?? '')}</span>
              <span class="mp-status-pill">${snap.isHost ? 'HOSTING LIVE' : snap.status === 'joined' ? 'CONNECTED' : 'CONNECTING...'}</span>
            </div>
            <div class="mp-box-sub">Track: <strong>#${currentRace.raceNumber ?? 1} ${escapeHtml(currentRace.city)}, ${escapeHtml(currentRace.code)}</strong></div>

            <div class="mp-share-row">
              <input type="text" readonly class="mp-input mono" value="${escapeHtml(snap.shareUrl)}" data-mp-url />
              <button type="button" class="results-btn" data-mp-act="copy">${this.mpCopyNotice ? '✅ COPIED!' : '📋 COPY LINK'}</button>
            </div>

            <div class="mp-roster">
              <div class="mp-label">CONNECTED RACERS (${snap.members.length} / 4)</div>
              ${rosterHtml || '<div class="mp-box-sub">Waiting for friends to open your shared link...</div>'}
            </div>

            ${snap.errorMessage ? `<div class="mp-note">${escapeHtml(snap.errorMessage)}</div>` : ''}

            <div class="mp-actions">
              ${
                snap.isHost
                  ? `<button type="button" class="results-btn primary results-btn-wide" data-mp-act="start">🔥 START LIVE RACE FOR ALL</button>`
                  : `<div class="mp-waiting-pill">⏳ Waiting for Host to start the race...</div>`
              }
              <button type="button" class="results-btn" data-mp-act="leave">🚪 LEAVE ROOM</button>
            </div>
          </div>
        `
        }
      </div>
    `;

    const nameInput = this.mpModalEl.querySelector<HTMLInputElement>('[data-mp-name]');
    nameInput?.addEventListener('change', () => {
      multiplayerManager.setLocalPlayerName(nameInput.value);
    });

    this.mpModalEl.querySelectorAll<HTMLButtonElement>('[data-mp-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        audioEngine.playUiClick();
        const act = btn.dataset.mpAct;
        if (act === 'close') {
          this.mpModalEl.classList.add('hidden');
        } else if (act === 'host') {
          if (nameInput) multiplayerManager.setLocalPlayerName(nameInput.value);
          const raceId = makeRaceId(state.currentStopId, state.activeCategoryId);
          multiplayerManager.hostRoom(raceId, gameStore.getState().equipped);
        } else if (act === 'join') {
          if (nameInput) multiplayerManager.setLocalPlayerName(nameInput.value);
          const codeInput = this.mpModalEl.querySelector<HTMLInputElement>('[data-mp-code]');
          if (codeInput && codeInput.value.trim()) {
            multiplayerManager.joinRoom(codeInput.value.trim(), null, gameStore.getState().equipped);
          }
        } else if (act === 'copy') {
          const urlInput = this.mpModalEl.querySelector<HTMLInputElement>('[data-mp-url]');
          const url = urlInput?.value || snap.shareUrl;
          navigator.clipboard?.writeText(url).catch(() => {
            urlInput?.select();
          });
          this.mpCopyNotice = 'COPIED';
          this.renderMultiplayerModal(multiplayerManager.getSnapshot());
          window.setTimeout(() => {
            this.mpCopyNotice = '';
            if (!this.mpModalEl.classList.contains('hidden')) {
              this.renderMultiplayerModal(multiplayerManager.getSnapshot());
            }
          }, 1800);
        } else if (act === 'start') {
          multiplayerManager.startMultiplayerRace();
        } else if (act === 'leave') {
          multiplayerManager.leaveRoom();
        }
      });
    });
  }

  private toggleRacePause(forceState?: boolean): void {
    if (!this.gameEngine || !this.pauseOverlayEl) return;
    const shouldPause =
      typeof forceState === 'boolean' ? forceState : !this.gameEngine.isPaused();
    if (shouldPause) {
      this.gameEngine.pause();
      this.pauseOverlayEl.classList.remove('hidden');
      this.gameHud?.setPaused(true);
    } else {
      this.gameEngine.resume();
      this.pauseOverlayEl.classList.add('hidden');
      this.gameHud?.setPaused(false);
    }
  }

  private resolveNextStop(currentStop: RouteStop): RouteStop | null {
    const state = gameStore.getState();
    const nextMapRace = getNextMapRace(state.activeTourId, currentStop.id);
    if (nextMapRace) return nextMapRace;

    // Fallback: pick first uncompleted race in active tour & category
    const tour = getTourById(state.activeTourId);
    for (const id of tour.stopIds) {
      const raceId = makeRaceId(id, state.activeCategoryId);
      if (!state.records[raceId]?.completed) {
        return getRaceById(raceId);
      }
    }
    return getRaceById(ROUTE_STOPS[0].id);
  }

  // =========================================================================
  // 6. FULL-SCREEN 3D SLOW-MO REPLAY STUDIO VIEW
  // =========================================================================

  private startReplayView(replay: SavedReplay): void {
    this.teardownCurrentView();
    this.activeView = 'replay';
    this.topNavEl.classList.add('hidden');
    this.stageEl.classList.add('fullscreen');

    const wrap = document.createElement('div');
    wrap.className = 'game-canvas-wrap';
    this.stageEl.appendChild(wrap);
    this.gameCanvasWrapEl = wrap;

    const engineHost = document.createElement('div');
    engineHost.className = 'game-engine-host';
    wrap.appendChild(engineHost);

    const stop = getRaceById(replay.stopId);
    const state = gameStore.getState();

    this.gameEngine = new GameEngine(engineHost, {
      onHudUpdate: (snapshot: HudSnapshot) => {
        this.replayOverlay?.update(snapshot);
      },
      onRunComplete: () => {
        // Replay playback loops or stops cleanly; no new run record created
      },
    });

    this.replayOverlay = new ReplayOverlay(wrap, replay, {
      onTogglePlay: () => {
        audioEngine.playUiClick();
        this.gameEngine?.replayTogglePlay();
      },
      onSetSpeed: (speed) => {
        audioEngine.playUiClick();
        this.gameEngine?.replaySetSpeed(speed);
      },
      onSeek: (timeSec) => {
        this.gameEngine?.replaySeek(timeSec);
      },
      onSetCamera: (mode) => {
        audioEngine.playUiClick();
        this.gameEngine?.replaySetCamera(mode);
      },
      onJumpToHighlight: () => {
        audioEngine.playUiClick();
        this.gameEngine?.replayJumpToHighlight();
      },
      onExit: () => {
        audioEngine.playUiClick();
        this.switchView(this.returnViewFromReplay);
      },
    });

    if (state.settings.musicEnabled) {
      audioEngine.setIntensity('slowmo');
      audioEngine.startMusic();
    }

    this.gameEngine.startReplay(replay, stop, state.settings.bloomEnabled);
  }
}

const appRoot = document.getElementById('app');
if (appRoot) {
  new NeonPegmanApp(appRoot);
}
