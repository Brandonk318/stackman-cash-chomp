import { gameStore } from '../data/store';
import { audioEngine } from '../engine/AudioEngine';

type Dir = 'left' | 'right' | 'up' | 'down' | 'none';
type CollectibleKind = 'none' | 'silver' | 'gold' | 'bill10' | 'bill20' | 'bill50' | 'bill100' | 'power';
type EnemyKind = 'ice_cube' | 'pig_head';
type EnemyMode = 'pen' | 'exiting' | 'active' | 'frightened' | 'eaten' | 'entering';

interface Vec2 {
  x: number;
  y: number;
}

interface EnemyEntity {
  id: string;
  name: string;
  kind: EnemyKind;
  variant: 0 | 1;
  x: number;
  y: number;
  dir: Dir;
  mode: EnemyMode;
  releaseTimer: number;
  decidedCol: number;
  decidedRow: number;
  scatterTarget: Vec2;
  snoFlavor: [string, string, string];
}

interface FloatingPop {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
  scale: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  maxAge: number;
}

export interface CashChompCallbacks {
  onBackToMap: () => void;
  onOpenWorkshop: () => void;
}

const COLS = 21;
const ROWS = 21;
const POWER_DURATION = 8.5;

const MAZE_TEMPLATE: readonly string[] = [
  '#####################',
  '#Psg1gsg2g#g2gsg1gsP#',
  '#s###s###s#s###s###s#',
  '#g5g2gsg1gCg1gsg2g5g#',
  '#s###s#s#####s#s###s#',
  '#1gsg1#g2g#g2g#1gsg1#',
  '#####s### # ###s#####',
  '#####s#  5C5  #s#####',
  '#####s# ##G## #s#####',
  '     g  #   #  g     ',
  '#####s# ##### #s#####',
  '#####s#  252  #s#####',
  '#####s# ##### #s#####',
  '#1gsg2gsg1#1gsg2gsg1#',
  '#s###s###s#s###s###s#',
  '#P2#g5gsg   gsg5g#2P#',
  '##s#s#s#######s#s#s##',
  '#g1gs#g2gs#sg2g#sg1g#',
  '#s######s###s######s#',
  '#5gsg2gsg1C1gsg2gsg5#',
  '#####################',
];

const LEVEL_THEMES: Array<{
  name: string;
  wallStroke: string;
  wallFill: string;
  wallGlow: string;
  bgTop: string;
  bgBot: string;
}> = [
  {
    name: 'MIAMI CASH VAULT',
    wallStroke: '#00f0ff',
    wallFill: '#0b1938',
    wallGlow: 'rgba(0, 240, 255, 0.55)',
    bgTop: '#050816',
    bgBot: '#0c1028',
  },
  {
    name: 'VEGAS HIGH-ROLLER',
    wallStroke: '#ffd426',
    wallFill: '#241508',
    wallGlow: 'rgba(255, 212, 38, 0.55)',
    bgTop: '#100718',
    bgBot: '#1d0d24',
  },
  {
    name: 'CDMX NEON MINT',
    wallStroke: '#39ff14',
    wallFill: '#082419',
    wallGlow: 'rgba(57, 255, 20, 0.55)',
    bgTop: '#041210',
    bgBot: '#091f1c',
  },
  {
    name: 'CYBER WALL STREET',
    wallStroke: '#ff2e93',
    wallFill: '#260b24',
    wallGlow: 'rgba(255, 46, 147, 0.55)',
    bgTop: '#0d051a',
    bgBot: '#1a0a2e',
  },
];

const DIR_VEC: Record<Dir, Vec2> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  none: { x: 0, y: 0 },
};

const OPPOSITE_DIR: Record<Dir, Dir> = {
  left: 'right',
  right: 'left',
  up: 'down',
  down: 'up',
  none: 'none',
};

const CARDINAL_DIRS: Dir[] = ['up', 'left', 'down', 'right'];

function dirToAngle(dir: Dir): number {
  switch (dir) {
    case 'right':
      return 0;
    case 'down':
      return Math.PI * 0.5;
    case 'left':
      return Math.PI;
    case 'up':
      return -Math.PI * 0.5;
    default:
      return 0;
  }
}

/**
 * Pac-Man style Neon Arcade Mini-Game:
 * Play as Pegman's glowing flaming-hair shaded head chomping Silver Coins, Gold Coins,
 * and $10 / $20 / $50 / $100 bills while chased by Ice Cubes & Pig Heads that
 * transform into Sno Cones & Hams when a Power-Up Coin is grabbed!
 */
export class CashChompMiniGame {
  private container: HTMLElement;
  private callbacks: CashChompCallbacks;

  private rootEl!: HTMLDivElement;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private scoreValEl!: HTMLSpanElement;
  private cashValEl!: HTMLSpanElement;
  private levelValEl!: HTMLSpanElement;
  private livesValEl!: HTMLSpanElement;
  private powerBarFillEl!: HTMLDivElement;
  private powerChipEl!: HTMLDivElement;
  private statusOverlayEl!: HTMLDivElement;
  private pauseBtnEl!: HTMLButtonElement;

  // Maze & Items
  private walls: boolean[][] = [];
  private gateCells: boolean[][] = [];
  private items: CollectibleKind[][] = [];
  private remainingItems = 0;

  // Player State
  private px = 10.5;
  private py = 15.5;
  private pDir: Dir = 'none';
  private pFacing: Dir = 'right';
  private queuedDir: Dir = 'none';
  private queuedTimer = 0;
  private heldDirs: Dir[] = [];
  private invulnTimer = 0;

  // Enemies
  private enemies: EnemyEntity[] = [];

  // Game Loop State
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private level = 1;
  private score = 0;
  private sessionCash = 0;
  private lives = 3;
  private powerTimer = 0;
  private powerCombo = 0;
  private paused = false;
  private gameOver = false;
  private levelClearTimer = 0;
  private hitFreezeTimer = 0;
  private readyTimer = 0.45;
  private snoConesEaten = 0;
  private hamsEaten = 0;
  private billsEaten = 0;
  private coinsEaten = 0;

  // FX
  private pops: FloatingPop[] = [];
  private particles: SparkParticle[] = [];
  private cellSize = 26;
  private boardOffsetX = 0;
  private boardOffsetY = 0;

  // Swipe Tracking
  private swipeStartX = 0;
  private swipeStartY = 0;
  private swiping = false;
  private swipeFiredDir: Dir | null = null;

  // Bound Listeners
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundResize: () => void;

  constructor(container: HTMLElement, callbacks: CashChompCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.boundKeyDown = this.onKeyDown.bind(this);
    this.boundKeyUp = this.onKeyUp.bind(this);
    this.boundBlur = this.onWindowBlur.bind(this);
    this.boundResize = this.resizeCanvas.bind(this);

    this.buildDom();
    this.startNewGame();

    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('resize', this.boundResize);

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private buildDom(): void {
    this.container.innerHTML = '';
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'cash-chomp-view';
    this.rootEl.innerHTML = `
      <div class="cc-top-bar">
        <div class="cc-title-block">
          <span class="cc-badge">🔥 ARCADE MINI-GAME</span>
          <h1 class="cc-title display-font">STACKMAN: CASH CHOMP</h1>
        </div>

        <div class="cc-stats-row mono">
          <div class="cc-stat"><small>SCORE</small><span data-cc-score>0</span></div>
          <div class="cc-stat cash"><small>EARNED</small><span data-cc-cash>+$0</span></div>
          <div class="cc-stat"><small>LEVEL</small><span data-cc-level>1</span></div>
          <div class="cc-stat"><small>LIVES</small><span data-cc-lives>🔥🔥🔥</span></div>
        </div>

        <div class="cc-power-chip hidden" data-cc-power-chip>
          <span>🍧🍖 POWER CHOMP!</span>
          <div class="cc-power-track"><div class="cc-power-fill" data-cc-power-fill></div></div>
        </div>

        <div class="cc-actions">
          <button type="button" class="cc-btn" data-cc-act="pause" title="Pause / Resume">⏸ PAUSE</button>
          <button type="button" class="cc-btn" data-cc-act="restart" title="Restart Game">🔄 RESTART</button>
          <button type="button" class="cc-btn" data-cc-act="workshop" title="Spend Cash in Workshop">🛒 SHOP</button>
          <button type="button" class="cc-btn" data-cc-act="map" title="Return to Map">🗺️ MAP</button>
        </div>
      </div>

      <div class="cc-stage">
        <div class="cc-canvas-shell">
          <canvas class="cc-canvas"></canvas>
          <div class="cc-overlay hidden" data-cc-overlay></div>
        </div>

        <div class="cc-legend-strip">
          <span class="cc-leg-item"><i class="cc-dot silver">$</i> Silver $5</span>
          <span class="cc-leg-item"><i class="cc-dot gold">$</i> Gold $10</span>
          <span class="cc-leg-item"><i class="cc-bill">$</i> $10 • $20 • $50 • $100 Bills</span>
          <span class="cc-leg-item">🧊 Ice Cube → 🍧 Sno Cone</span>
          <span class="cc-leg-item">🐷 Pig Head → 🍖 Ham</span>
          <span class="cc-leg-item mono">ARROWS / WASD / SWIPE</span>
        </div>
      </div>
    `;

    this.container.appendChild(this.rootEl);

    this.canvas = this.rootEl.querySelector('.cc-canvas') as HTMLCanvasElement;
    const context = this.canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context for Cash Chomp mini-game');
    }
    this.ctx = context;

    this.scoreValEl = this.rootEl.querySelector('[data-cc-score]') as HTMLSpanElement;
    this.cashValEl = this.rootEl.querySelector('[data-cc-cash]') as HTMLSpanElement;
    this.levelValEl = this.rootEl.querySelector('[data-cc-level]') as HTMLSpanElement;
    this.livesValEl = this.rootEl.querySelector('[data-cc-lives]') as HTMLSpanElement;
    this.powerChipEl = this.rootEl.querySelector('[data-cc-power-chip]') as HTMLDivElement;
    this.powerBarFillEl = this.rootEl.querySelector('[data-cc-power-fill]') as HTMLDivElement;
    this.statusOverlayEl = this.rootEl.querySelector('[data-cc-overlay]') as HTMLDivElement;
    this.pauseBtnEl = this.rootEl.querySelector('[data-cc-act="pause"]') as HTMLButtonElement;

    this.rootEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cc-act]');
      if (!btn || btn.disabled) return;
      btn.blur();
      const act = btn.dataset.ccAct;
      audioEngine.unlock();
      audioEngine.playUiClick();
      if (act === 'pause') {
        this.togglePause();
      } else if (act === 'restart') {
        this.startNewGame();
      } else if (act === 'workshop') {
        this.callbacks.onOpenWorkshop();
      } else if (act === 'map') {
        this.callbacks.onBackToMap();
      }
    });

    // Touch / Mouse Deliberate Swipe Steering (No accidental click-to-turn or finger-lift wiggle turns!)
    this.canvas.addEventListener('pointerdown', (e) => {
      audioEngine.unlock();
      this.swiping = true;
      this.swipeFiredDir = null;
      this.swipeStartX = e.clientX;
      this.swipeStartY = e.clientY;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.swiping) return;
      const dx = e.clientX - this.swipeStartX;
      const dy = e.clientY - this.swipeStartY;
      const threshold = this.swipeFiredDir ? 32 : 24;
      if (Math.hypot(dx, dy) >= threshold) {
        const dir: Dir =
          Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        if (dir !== this.swipeFiredDir) {
          this.setDesiredDir(dir);
          this.swipeFiredDir = dir;
          this.swipeStartX = e.clientX;
          this.swipeStartY = e.clientY;
        }
      }
    });

    this.canvas.addEventListener('pointerup', () => {
      this.swiping = false;
      this.swipeFiredDir = null;
    });

    this.canvas.addEventListener('pointercancel', () => {
      this.swiping = false;
      this.swipeFiredDir = null;
    });

    this.resizeCanvas();
  }

  private resizeCanvas(): void {
    const shell = this.canvas.parentElement;
    if (!shell) return;
    const rect = shell.getBoundingClientRect();
    const availW = Math.max(300, Math.floor(rect.width));
    const availH = Math.max(300, Math.floor(rect.height));
    const size = Math.min(availW, availH, 640);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this.canvas.width = Math.round(size * dpr);
    this.canvas.height = Math.round(size * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.cellSize = Math.floor(size / COLS);
    this.boardOffsetX = Math.floor((size - this.cellSize * COLS) * 0.5);
    this.boardOffsetY = Math.floor((size - this.cellSize * ROWS) * 0.5);
  }

  private startNewGame(): void {
    this.level = 1;
    this.score = 0;
    this.sessionCash = 0;
    this.lives = 3;
    this.paused = false;
    this.gameOver = false;
    this.snoConesEaten = 0;
    this.hamsEaten = 0;
    this.billsEaten = 0;
    this.coinsEaten = 0;
    this.pops = [];
    this.particles = [];
    this.heldDirs = [];
    this.statusOverlayEl.classList.add('hidden');
    this.pauseBtnEl.disabled = false;
    this.pauseBtnEl.textContent = '⏸ PAUSE';
    this.loadLevel(1);
    this.syncHud();
  }

  private loadLevel(lvl: number): void {
    this.level = lvl;
    this.walls = [];
    this.gateCells = [];
    this.items = [];
    this.remainingItems = 0;
    this.powerTimer = 0;
    this.powerCombo = 0;
    this.levelClearTimer = 0;
    this.hitFreezeTimer = 0;
    this.readyTimer = 0.45;

    for (let r = 0; r < ROWS; r++) {
      const rowStr = MAZE_TEMPLATE[r];
      const wRow: boolean[] = [];
      const gRow: boolean[] = [];
      const iRow: CollectibleKind[] = [];
      for (let c = 0; c < COLS; c++) {
        const ch = rowStr[c] ?? '#';
        wRow.push(ch === '#');
        gRow.push(ch === 'G');

        let item: CollectibleKind = 'none';
        if (ch === 's') item = 'silver';
        else if (ch === 'g') item = 'gold';
        else if (ch === '1') item = 'bill10';
        else if (ch === '2') item = 'bill20';
        else if (ch === '5') item = 'bill50';
        else if (ch === 'C') item = 'bill100';
        else if (ch === 'P') item = 'power';

        // On higher levels, upgrade some silver coins to extra $20/$50 bills for richer payouts!
        if (lvl >= 2 && item === 'silver' && (r + c + lvl) % 7 === 0) {
          item = lvl >= 3 ? 'bill50' : 'bill20';
        }

        iRow.push(item);
        if (item !== 'none') this.remainingItems++;
      }
      this.walls.push(wRow);
      this.gateCells.push(gRow);
      this.items.push(iRow);
    }

    this.resetPositions();
    this.syncHud();
  }

  private resetPositions(): void {
    this.px = 10.5;
    this.py = 15.5;
    this.pDir = 'none';
    this.pFacing = 'right';
    this.queuedDir = 'none';
    this.queuedTimer = 0;
    this.invulnTimer = 1.0;
    this.powerTimer = 0;
    this.powerCombo = 0;

    // 2 Ice Cubes (turn into Sno Cones!) + 2 Pig Heads (turn into Hams!)
    this.enemies = [
      {
        id: 'ice_1',
        name: 'CHILL CUBE',
        kind: 'ice_cube',
        variant: 0,
        x: 10.5,
        y: 7.5,
        dir: 'left',
        mode: 'active',
        releaseTimer: 0,
        decidedCol: -1,
        decidedRow: -1,
        scatterTarget: { x: 19, y: 1 },
        snoFlavor: ['#ff2e93', '#00e5ff', '#ffe600'],
      },
      {
        id: 'pig_1',
        name: 'PORK CHOP',
        kind: 'pig_head',
        variant: 0,
        x: 9.5,
        y: 9.5,
        dir: 'up',
        mode: 'pen',
        releaseTimer: 0.7,
        decidedCol: -1,
        decidedRow: -1,
        scatterTarget: { x: 1, y: 1 },
        snoFlavor: ['#ff6ec7', '#00f5d4', '#ffd426'],
      },
      {
        id: 'ice_2',
        name: 'FROST BLOCK',
        kind: 'ice_cube',
        variant: 1,
        x: 10.5,
        y: 9.5,
        dir: 'up',
        mode: 'pen',
        releaseTimer: 1.8,
        decidedCol: -1,
        decidedRow: -1,
        scatterTarget: { x: 19, y: 19 },
        snoFlavor: ['#39ff14', '#00f0ff', '#ff007f'],
      },
      {
        id: 'pig_2',
        name: 'OINK BOSS',
        kind: 'pig_head',
        variant: 1,
        x: 11.5,
        y: 9.5,
        dir: 'up',
        mode: 'pen',
        releaseTimer: 3.0,
        decidedCol: -1,
        decidedRow: -1,
        scatterTarget: { x: 1, y: 19 },
        snoFlavor: ['#ffbe0b', '#ff2e93', '#00f5ff'],
      },
    ];
  }

  private setDesiredDir(dir: Dir): void {
    if (dir === 'none' || this.gameOver) return;
    if (this.paused) this.togglePause(false);
    this.queuedDir = dir;
    this.queuedTimer = 0.22;
  }

  private keyToDir(key: string): Dir | null {
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') return 'left';
    if (key === 'ArrowRight' || key === 'd' || key === 'D') return 'right';
    if (key === 'ArrowUp' || key === 'w' || key === 'W') return 'up';
    if (key === 'ArrowDown' || key === 's' || key === 'S') return 'down';
    return null;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const dir = this.keyToDir(e.key);
    if (dir) {
      e.preventDefault();
      const idx = this.heldDirs.indexOf(dir);
      if (idx !== -1) this.heldDirs.splice(idx, 1);
      this.heldDirs.push(dir);
      this.setDesiredDir(dir);
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (!this.gameOver && this.lives > 0) {
        e.preventDefault();
        this.togglePause();
      }
    } else if (e.key === 'Enter' && this.gameOver) {
      e.preventDefault();
      this.startNewGame();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    const dir = this.keyToDir(e.key);
    if (dir) {
      const idx = this.heldDirs.indexOf(dir);
      if (idx !== -1) this.heldDirs.splice(idx, 1);
    }
  }

  private onWindowBlur(): void {
    this.heldDirs = [];
    this.swiping = false;
    this.swipeFiredDir = null;
  }

  private togglePause(force?: boolean): void {
    if (this.gameOver || this.lives <= 0) return;
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    this.pauseBtnEl.textContent = this.paused ? '▶ RESUME' : '⏸ PAUSE';
    if (this.paused) {
      this.statusOverlayEl.innerHTML = `
        <div class="cc-modal">
          <h2 class="display-font">⏸ PAUSED</h2>
          <p>Cash earned so far (<strong>+$${this.sessionCash.toLocaleString()}</strong>) is already banked in your STACKMAN account!</p>
          <div class="cc-modal-actions">
            <button type="button" class="results-btn primary" data-cc-act="pause">▶ RESUME</button>
            <button type="button" class="results-btn" data-cc-act="restart">🔄 RESTART</button>
          </div>
        </div>
      `;
      this.statusOverlayEl.classList.remove('hidden');
    } else {
      this.statusOverlayEl.classList.add('hidden');
    }
  }

  private isWalkableForPlayer(col: number, row: number): boolean {
    if (row < 0 || row >= ROWS) return false;
    // Left & right warp tunnel on row 9
    if (row === 9 && (col < 0 || col >= COLS)) return true;
    if (col < 0 || col >= COLS) return false;
    return !this.walls[row][col] && !this.gateCells[row][col];
  }

  private isWalkableForEnemy(col: number, row: number, allowGate: boolean): boolean {
    if (row < 0 || row >= ROWS) return false;
    if (row === 9 && (col < 0 || col >= COLS)) return true;
    if (col < 0 || col >= COLS) return false;
    if (this.walls[row][col]) return false;
    if (this.gateCells[row][col] && !allowGate) return false;
    return true;
  }

  private loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (!this.paused && !this.gameOver) {
      this.update(dt);
    }
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    this.elapsed += dt;
    this.updateFx(dt);

    if (this.levelClearTimer > 0) {
      this.levelClearTimer -= dt;
      if (this.levelClearTimer <= 0) {
        this.loadLevel(this.level + 1);
      }
      return;
    }

    if (this.hitFreezeTimer > 0) {
      this.hitFreezeTimer -= dt;
      if (this.hitFreezeTimer <= 0) {
        if (this.lives <= 0) {
          this.triggerGameOver();
        } else {
          this.resetPositions();
          this.readyTimer = 0.7;
        }
      }
      return;
    }

    if (this.readyTimer > 0) {
      this.readyTimer -= dt;
      return;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    // Power-Up Timer (Sno Cone & Ham mode!)
    if (this.powerTimer > 0) {
      this.powerTimer = Math.max(0, this.powerTimer - dt);
      this.powerChipEl.classList.remove('hidden');
      const pct = Math.max(0, Math.min(100, (this.powerTimer / POWER_DURATION) * 100));
      this.powerBarFillEl.style.width = `${pct.toFixed(1)}%`;
      if (this.powerTimer <= 0) {
        this.powerCombo = 0;
        this.powerChipEl.classList.add('hidden');
        for (const e of this.enemies) {
          if (e.mode === 'frightened') e.mode = 'active';
        }
      }
    } else {
      this.powerChipEl.classList.add('hidden');
    }

    this.updatePlayer(dt);
    this.checkCollectiblePickup();
    this.updateEnemies(dt);
    this.checkEnemyCollisions();
  }

  private updatePlayer(dt: number): void {
    if (this.heldDirs.length > 0) {
      this.queuedDir = this.heldDirs[this.heldDirs.length - 1];
      this.queuedTimer = 0.22;
    } else if (this.queuedTimer > 0) {
      this.queuedTimer = Math.max(0, this.queuedTimer - dt);
      if (this.queuedTimer === 0) this.queuedDir = 'none';
    }

    const speed = (6.3 + Math.min(1.4, (this.level - 1) * 0.25)) * (this.powerTimer > 0 ? 1.08 : 1.0);
    const col = Math.floor(this.px);
    const row = Math.floor(this.py);
    const cx = col + 0.5;
    const cy = row + 0.5;

    // Strictly manual turning: never executes stale buffers or auto-turns into corridors
    if (this.queuedDir !== 'none') {
      if (this.pDir === 'none') {
        const qv = DIR_VEC[this.queuedDir];
        if (this.isWalkableForPlayer(col + qv.x, row + qv.y)) {
          this.pDir = this.queuedDir;
          this.pFacing = this.pDir;
          this.queuedDir = 'none';
          this.queuedTimer = 0;
        }
      } else if (this.queuedDir === OPPOSITE_DIR[this.pDir]) {
        this.pDir = this.queuedDir;
        this.pFacing = this.pDir;
        this.queuedDir = 'none';
        this.queuedTimer = 0;
      } else if (this.queuedDir !== this.pDir) {
        const distToCenter = Math.hypot(this.px - cx, this.py - cy);
        const qv = DIR_VEC[this.queuedDir];
        if (distToCenter <= 0.26 && this.isWalkableForPlayer(col + qv.x, row + qv.y)) {
          this.px = cx;
          this.py = cy;
          this.pDir = this.queuedDir;
          this.pFacing = this.pDir;
          this.queuedDir = 'none';
          this.queuedTimer = 0;
        }
      }
    }

    // Advance smoothly along pDir
    if (this.pDir !== 'none') {
      const v = DIR_VEC[this.pDir];
      const nextX = this.px + v.x * speed * dt;
      const nextY = this.py + v.y * speed * dt;

      // Keep perpendicular axis centered cleanly in corridor
      if (v.x !== 0) {
        this.py += (cy - this.py) * Math.min(1, dt * 18);
      } else {
        this.px += (cx - this.px) * Math.min(1, dt * 18);
      }

      const aheadCol = col + v.x;
      const aheadRow = row + v.y;
      const canContinue = this.isWalkableForPlayer(aheadCol, aheadRow);

      if (!canContinue) {
        // Clamp cleanly to tile center if approaching wall
        if ((v.x > 0 && nextX >= cx) || (v.x < 0 && nextX <= cx)) {
          this.px = cx;
          this.pDir = 'none';
        } else if ((v.y > 0 && nextY >= cy) || (v.y < 0 && nextY <= cy)) {
          this.py = cy;
          this.pDir = 'none';
        } else {
          this.px = nextX;
          this.py = nextY;
        }
      } else {
        this.px = nextX;
        this.py = nextY;
      }
    }

    // Warp tunnel wrap on Row 9
    if (this.px < 0.05) {
      this.px = COLS - 0.06;
    } else if (this.px >= COLS - 0.05) {
      this.px = 0.06;
    }
  }

  private checkCollectiblePickup(): void {
    const col = Math.max(0, Math.min(COLS - 1, Math.floor(this.px)));
    const row = Math.max(0, Math.min(ROWS - 1, Math.floor(this.py)));
    const item = this.items[row]?.[col];
    if (!item || item === 'none') return;

    const dist = Math.hypot(this.px - (col + 0.5), this.py - (row + 0.5));
    if (dist > 0.44) return;

    this.items[row][col] = 'none';
    this.remainingItems = Math.max(0, this.remainingItems - 1);

    let cash = 0;
    let pts = 0;
    let popText = '';
    let popColor = '#ffd426';

    switch (item) {
      case 'silver':
        cash = 5;
        pts = 25;
        this.coinsEaten++;
        audioEngine.playPacChomp(false);
        this.spawnSparks(col + 0.5, row + 0.5, '#e2e8f0', 5);
        break;
      case 'gold':
        cash = 10;
        pts = 50;
        this.coinsEaten++;
        audioEngine.playPacChomp(true);
        this.spawnSparks(col + 0.5, row + 0.5, '#ffd426', 7);
        break;
      case 'bill10':
        cash = 10;
        pts = 100;
        popText = '+$10';
        popColor = '#4ade80';
        this.billsEaten++;
        audioEngine.playPacBill(10);
        this.spawnSparks(col + 0.5, row + 0.5, '#22c55e', 8);
        break;
      case 'bill20':
        cash = 20;
        pts = 200;
        popText = '+$20';
        popColor = '#34d399';
        this.billsEaten++;
        audioEngine.playPacBill(20);
        this.spawnSparks(col + 0.5, row + 0.5, '#10b981', 10);
        break;
      case 'bill50':
        cash = 50;
        pts = 400;
        popText = '+$50';
        popColor = '#00f5d4';
        this.billsEaten++;
        audioEngine.playPacBill(50);
        this.spawnSparks(col + 0.5, row + 0.5, '#00f5d4', 12);
        break;
      case 'bill100':
        cash = 100;
        pts = 800;
        popText = '+$100!';
        popColor = '#ffe600';
        this.billsEaten++;
        audioEngine.playPacBill(100);
        this.spawnSparks(col + 0.5, row + 0.5, '#ffe600', 16);
        break;
      case 'power':
        cash = 50;
        pts = 500;
        popText = '🍧 SNO CONE & 🍖 HAM TIME!';
        popColor = '#ff6ec7';
        this.coinsEaten++;
        this.activatePowerUp();
        this.spawnSparks(col + 0.5, row + 0.5, '#ff6ec7', 22);
        this.spawnSparks(col + 0.5, row + 0.5, '#00f0ff', 14);
        break;
    }

    if (cash > 0) {
      this.score += pts;
      this.sessionCash += cash;
      gameStore.addCash(cash);
      if (popText) {
        this.addPop(col + 0.5, row + 0.5, popText, popColor, item === 'power' ? 1.15 : 0.92);
      }
      this.syncHud();
    }

    if (this.remainingItems <= 0) {
      const clearBonus = 300 + this.level * 150;
      this.score += 1500;
      this.sessionCash += clearBonus;
      gameStore.addCash(clearBonus);
      audioEngine.playPacLevelClear();
      this.addPop(10.5, 10.5, `LEVEL ${this.level} CLEAR! +$${clearBonus}`, '#39ff14', 1.3);
      this.levelClearTimer = 1.9;
      this.syncHud();
    }
  }

  private activatePowerUp(): void {
    this.powerTimer = POWER_DURATION;
    this.powerCombo = 0;
    audioEngine.playPacPowerUp();

    for (const e of this.enemies) {
      if (e.mode === 'active' || e.mode === 'frightened') {
        e.mode = 'frightened';
        // Classic Pac-Man reversal when frightened!
        const rev = OPPOSITE_DIR[e.dir];
        const col = Math.floor(e.x);
        const row = Math.floor(e.y);
        const rv = DIR_VEC[rev];
        if (this.isWalkableForEnemy(col + rv.x, row + rv.y, false)) {
          e.dir = rev;
          e.decidedCol = -1;
          e.decidedRow = -1;
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const baseSpeed = 5.05 + Math.min(1.5, (this.level - 1) * 0.28);

    for (const e of this.enemies) {
      if (e.mode === 'pen') {
        e.releaseTimer -= dt;
        // Bob gently inside pen
        e.y = 9.5 + Math.sin(this.elapsed * 5 + e.variant * 2) * 0.12;
        if (e.releaseTimer <= 0) {
          e.mode = 'exiting';
        }
        continue;
      }

      if (e.mode === 'exiting') {
        const exitSpeed = 4.6;
        if (Math.abs(e.x - 10.5) > 0.08) {
          e.x += Math.sign(10.5 - e.x) * Math.min(Math.abs(10.5 - e.x), exitSpeed * dt);
        } else {
          e.x = 10.5;
          e.y -= exitSpeed * dt;
          if (e.y <= 7.5) {
            e.y = 7.5;
            e.mode = this.powerTimer > 0 ? 'frightened' : 'active';
            e.dir = e.variant === 0 ? 'left' : 'right';
            e.decidedCol = -1;
            e.decidedRow = -1;
          }
        }
        continue;
      }

      if (e.mode === 'entering') {
        const enterSpeed = 7.5;
        e.x = 10.5;
        e.y += enterSpeed * dt;
        if (e.y >= 9.5) {
          e.y = 9.5;
          e.mode = 'pen';
          e.releaseTimer = 0.9;
          e.decidedCol = -1;
          e.decidedRow = -1;
        }
        continue;
      }

      const speed =
        e.mode === 'eaten'
          ? baseSpeed * 2.15
          : e.mode === 'frightened'
            ? baseSpeed * 0.62
            : baseSpeed;

      // If eaten and reached gate top (10.5, 7.5), slide into pen!
      if (e.mode === 'eaten' && Math.hypot(e.x - 10.5, e.y - 7.5) < 0.34) {
        e.x = 10.5;
        e.y = 7.5;
        e.mode = 'entering';
        continue;
      }

      // Framerate-independent exact tile-center step consumption so chasers glide smoothly!
      let distLeft = speed * dt;
      let guard = 0;

      while (distLeft > 1e-6 && guard++ < 4) {
        const col = Math.max(0, Math.min(COLS - 1, Math.floor(e.x)));
        const row = Math.max(0, Math.min(ROWS - 1, Math.floor(e.y)));
        const cx = col + 0.5;
        const cy = row + 0.5;

        if (e.dir === 'left' || e.dir === 'right') e.y = cy;
        else if (e.dir === 'up' || e.dir === 'down') e.x = cx;

        const v = DIR_VEC[e.dir];
        const distToCenter = (cx - e.x) * v.x + (cy - e.y) * v.y;

        if (distToCenter > 1e-5) {
          if (distLeft >= distToCenter) {
            e.x = cx;
            e.y = cy;
            distLeft -= distToCenter;
            e.dir = this.chooseEnemyDirection(e, col, row);
            e.decidedCol = col;
            e.decidedRow = row;
            continue;
          } else {
            e.x += v.x * distLeft;
            e.y += v.y * distLeft;
            distLeft = 0;
            break;
          }
        }

        if (e.decidedCol !== col || e.decidedRow !== row) {
          e.x = cx;
          e.y = cy;
          e.dir = this.chooseEnemyDirection(e, col, row);
          e.decidedCol = col;
          e.decidedRow = row;
        }

        let fv = DIR_VEC[e.dir];
        if (!this.isWalkableForEnemy(col + fv.x, row + fv.y, false)) {
          e.x = cx;
          e.y = cy;
          e.dir = this.chooseEnemyDirection(e, col, row);
          e.decidedCol = col;
          e.decidedRow = row;
          fv = DIR_VEC[e.dir];
          if (!this.isWalkableForEnemy(col + fv.x, row + fv.y, false)) break;
        }

        const distToBorder =
          fv.x > 0
            ? col + 1 - e.x + 1e-4
            : fv.x < 0
              ? e.x - col + 1e-4
              : fv.y > 0
                ? row + 1 - e.y + 1e-4
                : e.y - row + 1e-4;

        const step = Math.min(distLeft, Math.max(1e-4, distToBorder));
        e.x += fv.x * step;
        e.y += fv.y * step;
        distLeft -= step;

        // Warp tunnel wrap
        if (e.x < 0.02) {
          e.x = COLS - 0.04;
          e.decidedCol = -1;
          e.decidedRow = -1;
        } else if (e.x >= COLS - 0.02) {
          e.x = 0.04;
          e.decidedCol = -1;
          e.decidedRow = -1;
        }
      }
    }
  }

  private bfsNextDir(
    startCol: number,
    startRow: number,
    targetCol: number,
    targetRow: number,
    legalDirs: Dir[]
  ): Dir | null {
    const tc = Math.max(0, Math.min(COLS - 1, Math.floor(targetCol)));
    const tr = Math.max(0, Math.min(ROWS - 1, Math.floor(targetRow)));
    const visited = new Uint8Array(ROWS * COLS);
    const queue: Array<[number, number, Dir]> = [];
    visited[startRow * COLS + startCol] = 1;

    for (const d of legalDirs) {
      const dv = DIR_VEC[d];
      let nc = startCol + dv.x;
      const nr = startRow + dv.y;
      if (nr === 9 && nc < 0) nc = COLS - 1;
      else if (nr === 9 && nc >= COLS) nc = 0;
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      if (nc === tc && nr === tr) return d;
      const idx = nr * COLS + nc;
      if (!visited[idx]) {
        visited[idx] = 1;
        queue.push([nc, nr, d]);
      }
    }

    let head = 0;
    while (head < queue.length) {
      const [cc, cr, firstDir] = queue[head++];
      for (const d of CARDINAL_DIRS) {
        const dv = DIR_VEC[d];
        let nc = cc + dv.x;
        const nr = cr + dv.y;
        if (nr === 9 && nc < 0) nc = COLS - 1;
        else if (nr === 9 && nc >= COLS) nc = 0;
        if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
        if (!this.isWalkableForEnemy(nc, nr, false)) continue;
        const idx = nr * COLS + nc;
        if (visited[idx]) continue;
        if (nc === tc && nr === tr) return firstDir;
        visited[idx] = 1;
        queue.push([nc, nr, firstDir]);
      }
    }
    return null;
  }

  private chooseEnemyDirection(e: EnemyEntity, col: number, row: number): Dir {
    const rev = OPPOSITE_DIR[e.dir];
    const legal: Dir[] = [];
    for (const d of CARDINAL_DIRS) {
      if (d === rev) continue;
      const dv = DIR_VEC[d];
      if (this.isWalkableForEnemy(col + dv.x, row + dv.y, false)) {
        legal.push(d);
      }
    }

    if (legal.length === 0) {
      const rv = DIR_VEC[rev];
      if (this.isWalkableForEnemy(col + rv.x, row + rv.y, false)) return rev;
      const any = CARDINAL_DIRS.find((d) =>
        this.isWalkableForEnemy(col + DIR_VEC[d].x, row + DIR_VEC[d].y, false)
      );
      return any ?? 'left';
    }
    if (legal.length === 1) return legal[0];

    if (e.mode === 'frightened') {
      // Sno Cones & Hams actively flee away from flaming-hair Stackman!
      let bestDir = legal[0];
      let maxDist = -Infinity;
      for (const d of legal) {
        const dv = DIR_VEC[d];
        const dist = Math.hypot(col + dv.x + 0.5 - this.px, row + dv.y + 0.5 - this.py);
        const jitter = Math.random() * 0.45;
        if (dist + jitter > maxDist) {
          maxDist = dist + jitter;
          bestDir = d;
        }
      }
      return bestDir;
    }

    if (e.mode === 'eaten') {
      const bfsDir = this.bfsNextDir(col, row, 10, 7, legal);
      if (bfsDir) return bfsDir;
    }

    const scatterCycle = this.elapsed % 24 > 21.5;
    let targetX = Math.floor(this.px);
    let targetY = Math.floor(this.py);

    if (scatterCycle) {
      targetX = e.scatterTarget.x;
      targetY = e.scatterTarget.y;
    } else if (e.kind === 'ice_cube' && e.variant === 0) {
      // Direct relentless BFS hunter straight toward Stackman
      const bfsDir = this.bfsNextDir(col, row, targetX, targetY, legal);
      if (bfsDir) return bfsDir;
    } else if (e.kind === 'pig_head' && e.variant === 0) {
      // Ambush 3 tiles ahead of Stackman using BFS
      const pv = DIR_VEC[this.pFacing];
      let ax = targetX;
      let ay = targetY;
      for (let step = 3; step >= 1; step--) {
        const cx = targetX + pv.x * step;
        const cy = targetY + pv.y * step;
        if (this.isWalkableForEnemy(cx, cy, false)) {
          ax = cx;
          ay = cy;
          break;
        }
      }
      const bfsDir = this.bfsNextDir(col, row, ax, ay, legal);
      if (bfsDir) return bfsDir;
    } else if (e.kind === 'ice_cube' && e.variant === 1) {
      // Flanking Ice Cube: locks onto Stackman via BFS within 8 tiles
      if (Math.hypot(col + 0.5 - this.px, row + 0.5 - this.py) <= 8.0) {
        const bfsDir = this.bfsNextDir(col, row, targetX, targetY, legal);
        if (bfsDir) return bfsDir;
      } else {
        targetX = Math.max(1, Math.min(COLS - 2, targetX + (this.px < 10.5 ? 3 : -3)));
      }
    } else if (e.kind === 'pig_head' && e.variant === 1) {
      // Pincer Pig Head: relentless BFS chase
      const bfsDir = this.bfsNextDir(col, row, targetX, targetY, legal);
      if (bfsDir) return bfsDir;
    }

    let bestDir = legal[0];
    let minDist = Infinity;
    for (const d of legal) {
      const dv = DIR_VEC[d];
      const dist = Math.hypot(col + dv.x + 0.5 - (targetX + 0.5), row + dv.y + 0.5 - (targetY + 0.5));
      if (dist < minDist) {
        minDist = dist;
        bestDir = d;
      }
    }
    return bestDir;
  }

  private checkEnemyCollisions(): void {
    for (const e of this.enemies) {
      if (e.mode === 'pen' || e.mode === 'exiting' || e.mode === 'eaten' || e.mode === 'entering') {
        continue;
      }
      const dist = Math.hypot(this.px - e.x, this.py - e.y);
      if (dist > 0.64) continue;

      if (e.mode === 'frightened') {
        // CHOMP THE SNO CONE OR HAM!!
        e.mode = 'eaten';
        this.powerCombo++;
        const bonusCash = 200 * Math.pow(2, Math.min(3, this.powerCombo - 1));
        const bonusPts = bonusCash * 2;
        this.score += bonusPts;
        this.sessionCash += bonusCash;
        gameStore.addCash(bonusCash);

        if (e.kind === 'ice_cube') {
          this.snoConesEaten++;
          this.addPop(e.x, e.y, `🍧 SNO CONE +$${bonusCash}!`, '#00f5ff', 1.18);
          this.spawnSparks(e.x, e.y, '#00f5ff', 18);
          this.spawnSparks(e.x, e.y, '#ff2e93', 12);
        } else {
          this.hamsEaten++;
          this.addPop(e.x, e.y, `🍖 HAM CHOMP +$${bonusCash}!`, '#ff8fab', 1.18);
          this.spawnSparks(e.x, e.y, '#ff6b9d', 18);
          this.spawnSparks(e.x, e.y, '#ffd426', 12);
        }
        audioEngine.playPacEatEnemy(this.powerCombo);
        this.syncHud();
      } else if (this.invulnTimer <= 0) {
        // Caught by an Ice Cube or Pig Head!
        this.lives = Math.max(0, this.lives - 1);
        if (this.lives <= 0) {
          this.pauseBtnEl.disabled = true;
        }
        this.hitFreezeTimer = 0.95;
        audioEngine.playPacHit();
        this.spawnSparks(this.px, this.py, '#ff4500', 22);
        this.addPop(
          this.px,
          this.py,
          e.kind === 'ice_cube' ? '🧊 FROZEN!' : '🐷 OINKED!',
          '#ff4d6d',
          1.2
        );
        this.syncHud();
        return;
      }
    }
  }

  private triggerGameOver(): void {
    this.gameOver = true;
    this.paused = false;
    this.pauseBtnEl.disabled = true;
    this.pauseBtnEl.textContent = '⏸ PAUSE';
    this.statusOverlayEl.innerHTML = `
      <div class="cc-modal">
        <div class="results-kicker mono">🔥 STACKMAN: CASH CHOMP • LEVEL ${this.level}</div>
        <h2 class="display-font">BANKROLL STACKED!</h2>
        <div class="cc-final-cash">+$${this.sessionCash.toLocaleString()}</div>
        <div class="cc-final-stats mono">
          <span>🏆 SCORE ${this.score.toLocaleString()}</span>
          <span>🪙 ${this.coinsEaten} COINS</span>
          <span>💵 ${this.billsEaten} BILLS</span>
          <span>🍧 ${this.snoConesEaten} SNO CONES</span>
          <span>🍖 ${this.hamsEaten} HAMS</span>
        </div>
        <div class="cc-modal-actions">
          <button type="button" class="results-btn primary" data-cc-act="restart">🔥 PLAY AGAIN</button>
          <button type="button" class="results-btn" data-cc-act="workshop">🛒 SPEND CASH</button>
          <button type="button" class="results-btn" data-cc-act="map">🗺️ BACK TO MAP</button>
        </div>
      </div>
    `;
    this.statusOverlayEl.classList.remove('hidden');
  }

  private addPop(x: number, y: number, text: string, color: string, scale = 1): void {
    this.pops.push({ x, y, text, color, age: 0, maxAge: 1.05, scale });
    if (this.pops.length > 16) this.pops.shift();
  }

  private spawnSparks(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 3.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        color,
        size: 1.8 + Math.random() * 2.4,
        age: 0,
        maxAge: 0.35 + Math.random() * 0.25,
      });
    }
    if (this.particles.length > 140) {
      this.particles.splice(0, this.particles.length - 140);
    }
  }

  private updateFx(dt: number): void {
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.age += dt;
      p.y -= dt * 1.15;
      if (p.age >= p.maxAge) this.pops.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const s = this.particles[i];
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.age >= s.maxAge) this.particles.splice(i, 1);
    }
  }

  private syncHud(): void {
    this.scoreValEl.textContent = this.score.toLocaleString();
    this.cashValEl.textContent = `+$${this.sessionCash.toLocaleString()}`;
    this.levelValEl.textContent = String(this.level);
    this.livesValEl.textContent = this.lives > 0 ? '🔥'.repeat(this.lives) : '💀';
  }

  // =========================================================================
  // HIGH-CRAFT NEON CANVAS RENDERER
  // =========================================================================

  private render(): void {
    const ctx = this.ctx;
    const cs = this.cellSize;
    const ox = this.boardOffsetX;
    const oy = this.boardOffsetY;
    const totalW = cs * COLS;
    const totalH = cs * ROWS;
    const theme = LEVEL_THEMES[(this.level - 1) % LEVEL_THEMES.length];

    // Background
    const bgGrad = ctx.createLinearGradient(0, 0, 0, totalH + oy * 2);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(1, theme.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, totalW + ox * 2, totalH + oy * 2);

    // Subtle neon floor grid
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(ox + c * cs, oy);
      ctx.lineTo(ox + c * cs, oy + totalH);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + r * cs);
      ctx.lineTo(ox + totalW, oy + r * cs);
      ctx.stroke();
    }

    // Power-up subtle neon pulse border
    if (this.powerTimer > 0) {
      const pulse = 0.28 + Math.sin(this.elapsed * 12) * 0.16;
      ctx.strokeStyle = `rgba(255, 110, 199, ${pulse})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(ox + 2, oy + 2, totalW - 4, totalH - 4);
    }

    // 1. Maze Walls & Pen Gate
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = ox + c * cs;
        const y = oy + r * cs;
        if (this.walls[r][c]) {
          const pad = Math.max(1.5, cs * 0.09);
          ctx.fillStyle = theme.wallFill;
          this.roundRect(ctx, x + pad, y + pad, cs - pad * 2, cs - pad * 2, Math.max(3, cs * 0.22));
          ctx.fill();
          ctx.strokeStyle = theme.wallStroke;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (this.gateCells[r][c]) {
          ctx.fillStyle = '#ff6ec7';
          ctx.fillRect(x + 2, y + cs * 0.42, cs - 4, cs * 0.18);
        }
      }
    }

    // Warp tunnel chevron hints on Row 9
    const warpY = oy + 9.5 * cs;
    ctx.fillStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.font = `700 ${Math.round(cs * 0.45)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('«', ox + cs * 0.4, warpY);
    ctx.fillText('»', ox + totalW - cs * 0.4, warpY);

    // 2. Collectibles: Silver Coins, Gold Coins, $10 / $20 / $50 / $100 Bills & Power-Up Coins!
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const item = this.items[r][c];
        if (item === 'none') continue;
        const cx = ox + (c + 0.5) * cs;
        const cy = oy + (r + 0.5) * cs;
        this.drawCollectible(ctx, cx, cy, cs, item);
      }
    }

    // 3. Enemies: Ice Cubes -> Sno Cones & Pig Heads -> Hams!
    for (const e of this.enemies) {
      const ex = ox + e.x * cs;
      const ey = oy + e.y * cs;
      this.drawEnemy(ctx, ex, ey, cs, e);
    }

    // 4. Player: Pegman Head with Smooth Glowing Flaming Hair & Neon Shades!
    const px = ox + this.px * cs;
    const py = oy + this.py * cs;
    if (this.invulnTimer <= 0 || Math.floor(this.elapsed * 16) % 2 === 0) {
      this.drawFlamingShadedPegmanHead(ctx, px, py, cs);
    }

    // 5. Spark Particles & Crisp Floating Cash Pops
    for (const s of this.particles) {
      const alpha = Math.max(0, 1 - s.age / s.maxAge);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(ox + s.x * cs, oy + s.y * cs, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const p of this.pops) {
      const alpha = Math.max(0, 1 - p.age / p.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(cs * 0.5 * p.scale)}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(0,0,0,0.9)';
      ctx.lineWidth = 3;
      const sx = ox + p.x * cs;
      const sy = oy + p.y * cs;
      ctx.strokeText(p.text, sx, sy);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, sx, sy);
      ctx.restore();
    }

    // Brief READY banner on center pen
    if (this.readyTimer > 0 && !this.gameOver) {
      ctx.save();
      ctx.font = `900 ${Math.round(cs * 0.72)}px "Chakra Petch", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffd426';
      ctx.strokeStyle = '#050816';
      ctx.lineWidth = 4;
      ctx.strokeText(`READY! ${theme.name}`, ox + 10.5 * cs, oy + 11.5 * cs);
      ctx.fillText(`READY! ${theme.name}`, ox + 10.5 * cs, oy + 11.5 * cs);
      ctx.restore();
    }
  }

  private drawCollectible(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    cs: number,
    kind: CollectibleKind
  ): void {
    if (kind === 'none') return;
    if (kind === 'silver' || kind === 'gold') {
      const r = cs * (kind === 'gold' ? 0.24 : 0.2);
      const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      if (kind === 'gold') {
        grad.addColorStop(0, '#fff7b2');
        grad.addColorStop(0.55, '#ffd426');
        grad.addColorStop(1, '#c97a00');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.55, '#cbd5e1');
        grad.addColorStop(1, '#64748b');
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = kind === 'gold' ? '#fff3a1' : '#f1f5f9';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = kind === 'gold' ? '#5c3300' : '#1e293b';
      ctx.font = `900 ${Math.max(7, Math.round(r * 1.25))}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', cx, cy + 0.5);
      return;
    }

    if (kind === 'power') {
      const pulse = 1 + Math.sin(this.elapsed * 8) * 0.14;
      const r = cs * 0.36 * pulse;
      // Glowing rainbow halo
      const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.65);
      halo.addColorStop(0, 'rgba(255, 212, 38, 0.92)');
      halo.addColorStop(0.5, 'rgba(255, 46, 147, 0.52)');
      halo.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Power-up coin body
      const coinGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, 1, cx, cy, r);
      coinGrad.addColorStop(0, '#ffffff');
      coinGrad.addColorStop(0.4, '#ffd426');
      coinGrad.addColorStop(0.85, '#ff6a00');
      coinGrad.addColorStop(1, '#ff006e');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = coinGrad;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#1b0726';
      ctx.font = `900 ${Math.max(9, Math.round(r * 1.15))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', cx, cy + 0.5);
      return;
    }

    // Crisp $10, $20, $50, $100 Dollar Bills!
    const billMeta: Record<
      'bill10' | 'bill20' | 'bill50' | 'bill100',
      { label: string; bg: string; border: string; text: string }
    > = {
      bill10: { label: '10', bg: '#15803d', border: '#86efac', text: '#f0fdf4' },
      bill20: { label: '20', bg: '#059669', border: '#6ee7b7', text: '#ecfdf5' },
      bill50: { label: '50', bg: '#0d9488', border: '#5eead4', text: '#fef08a' },
      bill100: { label: '100', bg: '#166534', border: '#fde047', text: '#fef08a' },
    };
    const meta = billMeta[kind];
    const bw = cs * 0.78;
    const bh = cs * 0.48;
    const bob = Math.sin(this.elapsed * 4.5 + cx * 0.1) * 1.1;

    ctx.save();
    ctx.translate(cx, cy + bob);
    if (kind === 'bill100') {
      ctx.shadowColor = '#fde047';
      ctx.shadowBlur = 7;
    }
    ctx.fillStyle = meta.bg;
    this.roundRect(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 2.5);
    ctx.fill();
    ctx.strokeStyle = meta.border;
    ctx.lineWidth = kind === 'bill100' ? 1.5 : 1.1;
    ctx.stroke();

    // Inner currency oval tint
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(0, 0, bw * 0.28, bh * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = meta.text;
    ctx.font = `900 ${Math.max(7, Math.round(bh * 0.68))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.label, 0, 0.5);
    ctx.restore();
  }

  private drawFlamingShadedPegmanHead(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    cs: number
  ): void {
    const r = cs * 0.45;
    const angle = dirToAngle(this.pFacing);
    const chomp =
      this.pDir === 'none'
        ? 0.16
        : 0.08 + Math.abs(Math.sin(this.elapsed * 15)) * 0.34;

    ctx.save();
    ctx.translate(cx, cy);

    // 1. SMOOTH GLOWING FLAMING HAIR (billowing smoothly behind & atop the head!)
    const vx = DIR_VEC[this.pFacing].x;
    const vy = DIR_VEC[this.pFacing].y;
    const trailX = -vx * r * 0.55;
    const trailY = -vy * r * 0.45 - r * 0.55;
    const wave = Math.sin(this.elapsed * 11) * r * 0.14;
    const wave2 = Math.cos(this.elapsed * 8.5) * r * 0.12;

    // Outer smooth translucent flame veil
    const flameOuter = ctx.createRadialGradient(
      trailX * 0.3,
      -r * 0.55,
      r * 0.1,
      trailX * 0.8,
      trailY - r * 0.25,
      r * 1.45
    );
    flameOuter.addColorStop(0, 'rgba(255, 240, 140, 0.95)');
    flameOuter.addColorStop(0.45, 'rgba(255, 115, 0, 0.85)');
    flameOuter.addColorStop(0.85, 'rgba(255, 0, 110, 0.52)');
    flameOuter.addColorStop(1, 'rgba(255, 0, 110, 0)');

    ctx.fillStyle = flameOuter;
    ctx.beginPath();
    ctx.moveTo(-r * 0.78, -r * 0.2);
    ctx.bezierCurveTo(
      -r * 0.95 + wave,
      -r * 1.15,
      trailX - r * 0.35 + wave2,
      trailY - r * 0.9,
      trailX * 0.95 + wave,
      trailY - r * 0.85
    );
    ctx.bezierCurveTo(
      trailX + r * 0.55 - wave2,
      trailY - r * 0.75,
      r * 0.95 - wave,
      -r * 1.05,
      r * 0.78,
      -r * 0.15
    );
    ctx.closePath();
    ctx.fill();

    // Inner bright molten gold flame crest (smooth curves, ZERO jagged spikes!)
    const flameInner = ctx.createLinearGradient(0, -r * 0.1, trailX, trailY - r * 0.65);
    flameInner.addColorStop(0, '#fff7ad');
    flameInner.addColorStop(0.55, '#ff8800');
    flameInner.addColorStop(1, '#ff1f8f');
    ctx.fillStyle = flameInner;
    ctx.beginPath();
    ctx.moveTo(-r * 0.56, -r * 0.3);
    ctx.bezierCurveTo(
      -r * 0.62 - wave2,
      -r * 1.05,
      trailX * 0.6 + wave,
      trailY - r * 0.7,
      trailX * 0.7 + wave2,
      trailY - r * 0.55
    );
    ctx.bezierCurveTo(
      trailX * 0.4 + r * 0.55,
      trailY - r * 0.45,
      r * 0.62 + wave,
      -r * 0.95,
      r * 0.56,
      -r * 0.3
    );
    ctx.closePath();
    ctx.fill();

    // 2. GLOSSY GOLDEN PEGMAN HEAD WITH CHOMPING PAC-MAN MOUTH!
    ctx.save();
    ctx.rotate(angle);
    const headGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r);
    headGrad.addColorStop(0, '#fff494');
    headGrad.addColorStop(0.58, '#ffd426');
    headGrad.addColorStop(1, '#e68a00');

    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, chomp, Math.PI * 2 - chomp);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fff5b8';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // 3. COOL NEON AVIATOR SHADES (always right-side up across Pegman's brow!)
    const lookX = vx * r * 0.2;
    const lookY = vy * r * 0.12 - r * 0.22;
    ctx.save();
    ctx.translate(lookX, lookY);

    // Bridge
    ctx.strokeStyle = '#00f5ff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r * 0.14, -r * 0.04);
    ctx.lineTo(r * 0.14, -r * 0.04);
    ctx.stroke();

    // Left & Right aviator lenses
    for (const s of [-1, 1]) {
      const lx = s * r * 0.3;
      const lensGrad = ctx.createLinearGradient(lx - r * 0.2, -r * 0.16, lx + r * 0.2, r * 0.16);
      lensGrad.addColorStop(0, '#0f172a');
      lensGrad.addColorStop(0.55, '#1e1b4b');
      lensGrad.addColorStop(1, '#00c2ff');
      ctx.fillStyle = lensGrad;
      ctx.beginPath();
      ctx.ellipse(lx, 0.5, r * 0.24, r * 0.17, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#00f5ff';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Lens glossy reflection slash
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx - r * 0.1, -r * 0.06);
      ctx.lineTo(lx + r * 0.06, -r * 0.02);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    cs: number,
    e: EnemyEntity
  ): void {
    const r = cs * 0.44;
    const bob = Math.sin(this.elapsed * 8 + e.variant * 2.1) * 1.4;

    ctx.save();
    ctx.translate(cx, cy + bob);

    // Eaten eyes zooming back to center pen!
    if (e.mode === 'eaten' || e.mode === 'entering') {
      const dv = DIR_VEC[e.dir];
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(s * r * 0.28, -r * 0.05, r * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = e.kind === 'ice_cube' ? '#00e5ff' : '#ff2e93';
        ctx.beginPath();
        ctx.arc(s * r * 0.28 + dv.x * 2, -r * 0.05 + dv.y * 2, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const isWarningFlash =
      e.mode === 'frightened' && this.powerTimer < 2.1 && Math.floor(this.elapsed * 10) % 2 === 0;

    if (e.mode === 'frightened') {
      // POWER-UP TRANSFORMATION: Ice Cube -> SNO CONE, Pig Head -> HAM!!
      if (e.kind === 'ice_cube') {
        this.drawSnoCone(ctx, r, e.snoFlavor, isWarningFlash);
      } else {
        this.drawHam(ctx, r, isWarningFlash);
      }
      ctx.restore();
      return;
    }

    // NORMAL CHASER FORM: Ice Cube OR Pig Head!
    if (e.kind === 'ice_cube') {
      this.drawIceCube(ctx, r, e.dir, e.variant);
    } else {
      this.drawPigHead(ctx, r, e.dir, e.variant);
    }

    ctx.restore();
  }

  /** Chaser 1: Glossy Faceted Cyan ICE CUBE with angry eyes */
  private drawIceCube(
    ctx: CanvasRenderingContext2D,
    r: number,
    dir: Dir,
    variant: 0 | 1
  ): void {
    const size = r * 1.72;
    const half = size * 0.5;
    const grad = ctx.createLinearGradient(-half, -half, half, half);
    if (variant === 0) {
      grad.addColorStop(0, '#e0faff');
      grad.addColorStop(0.45, '#38bdf8');
      grad.addColorStop(1, '#0369a1');
    } else {
      grad.addColorStop(0, '#ecfeff');
      grad.addColorStop(0.45, '#22d3ee');
      grad.addColorStop(1, '#1d4ed8');
    }

    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 8;
    ctx.fillStyle = grad;
    this.roundRect(ctx, -half, -half, size, size, r * 0.34);
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner ice-cube refracted sheen facet
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.moveTo(-half + 3, -half + 3);
    ctx.lineTo(half * 0.35, -half + 3);
    ctx.lineTo(-half + 3, half * 0.35);
    ctx.closePath();
    ctx.fill();

    // Angry frosty eyes tracking movement direction
    const dv = DIR_VEC[dir];
    for (const s of [-1, 1]) {
      const ex = s * r * 0.32;
      const ey = -r * 0.06;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex + dv.x * 2, ey + dv.y * 2, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      // Angry brow
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ex - s * r * 0.22, ey - r * 0.26);
      ctx.lineTo(ex + s * r * 0.2, ey - r * 0.14);
      ctx.stroke();
    }
  }

  /** Transformed Ice Cube: Colorful Rainbow SNO CONE in a white paper cup! */
  private drawSnoCone(
    ctx: CanvasRenderingContext2D,
    r: number,
    flavors: [string, string, string],
    flashWhite: boolean
  ): void {
    // Fluffy rainbow shaved-ice dome on top
    const domeY = -r * 0.18;
    const domeR = r * 0.78;
    const domeGrad = ctx.createLinearGradient(-domeR, domeY - domeR, domeR, domeY + domeR * 0.4);
    if (flashWhite) {
      domeGrad.addColorStop(0, '#ffffff');
      domeGrad.addColorStop(1, '#bae6fd');
    } else {
      domeGrad.addColorStop(0, flavors[0]);
      domeGrad.addColorStop(0.5, flavors[1]);
      domeGrad.addColorStop(1, flavors[2]);
    }
    ctx.fillStyle = domeGrad;
    ctx.beginPath();
    ctx.arc(0, domeY, domeR, Math.PI, 0);
    ctx.arc(domeR * 0.52, domeY - domeR * 0.15, domeR * 0.48, -0.3, Math.PI * 0.5);
    ctx.arc(-domeR * 0.52, domeY - domeR * 0.15, domeR * 0.48, Math.PI * 0.5, Math.PI + 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // White paper V-cone cup below
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-r * 0.68, -r * 0.1);
    ctx.lineTo(r * 0.68, -r * 0.1);
    ctx.lineTo(0, r * 0.96);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Cute cone stripe
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, r * 0.25);
    ctx.lineTo(r * 0.42, r * 0.25);
    ctx.stroke();

    // Scared cartoon eyes on the Sno Cone dome!
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s * r * 0.25, -r * 0.32, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(s * r * 0.25, -r * 0.32, r * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Chaser 2: Neon Pink Cartoon PIG HEAD with floppy ears & big snout */
  private drawPigHead(
    ctx: CanvasRenderingContext2D,
    r: number,
    dir: Dir,
    variant: 0 | 1
  ): void {
    const basePink = variant === 0 ? '#ff8fab' : '#f472b6';
    const darkPink = variant === 0 ? '#db2777' : '#be185d';

    // Pointy pig ears on top
    for (const s of [-1, 1]) {
      ctx.fillStyle = basePink;
      ctx.beginPath();
      ctx.moveTo(s * r * 0.25, -r * 0.62);
      ctx.lineTo(s * r * 0.88, -r * 1.02);
      ctx.lineTo(s * r * 0.78, -r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fce7f3';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Inner ear
      ctx.fillStyle = darkPink;
      ctx.beginPath();
      ctx.moveTo(s * r * 0.38, -r * 0.58);
      ctx.lineTo(s * r * 0.74, -r * 0.84);
      ctx.lineTo(s * r * 0.68, -r * 0.34);
      ctx.closePath();
      ctx.fill();
    }

    // Round pig face
    const faceGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.1, 0, 0, r * 0.92);
    faceGrad.addColorStop(0, '#ffd6e7');
    faceGrad.addColorStop(0.6, basePink);
    faceGrad.addColorStop(1, darkPink);
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.arc(0, r * 0.04, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbcfe8';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Big oval pig snout + 2 nostrils
    ctx.fillStyle = '#fda4af';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.3, r * 0.44, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9d174d';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#500724';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * r * 0.16, r * 0.3, r * 0.075, r * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Angry pig eyes
    const dv = DIR_VEC[dir];
    for (const s of [-1, 1]) {
      const ex = s * r * 0.33;
      const ey = -r * 0.18;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex + dv.x * 1.8, ey + dv.y * 1.8, r * 0.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#500724';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ex - s * r * 0.2, ey - r * 0.22);
      ctx.lineTo(ex + s * r * 0.16, ey - r * 0.1);
      ctx.stroke();
    }
  }

  /** Transformed Pig Head: Juicy Cartoon Bone-In Glazed HAM! */
  private drawHam(
    ctx: CanvasRenderingContext2D,
    r: number,
    flashWhite: boolean
  ): void {
    // Classic white cartoon bone sticking out to the right!
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.rect(r * 0.25, -r * 0.14, r * 0.62, r * 0.28);
    ctx.fill();
    ctx.stroke();
    // Bone knuckle knobs
    for (const ky of [-r * 0.14, r * 0.14]) {
      ctx.beginPath();
      ctx.arc(r * 0.88, ky, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Plump spiral-glazed ham roast body
    const hamGrad = ctx.createRadialGradient(-r * 0.35, -r * 0.25, r * 0.1, -r * 0.12, 0, r * 0.85);
    if (flashWhite) {
      hamGrad.addColorStop(0, '#ffffff');
      hamGrad.addColorStop(1, '#fecdd3');
    } else {
      hamGrad.addColorStop(0, '#fda4af');
      hamGrad.addColorStop(0.55, '#e11d48');
      hamGrad.addColorStop(1, '#9f1239');
    }
    ctx.fillStyle = hamGrad;
    ctx.beginPath();
    ctx.ellipse(-r * 0.14, 0, r * 0.72, r * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe4e6';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Glazed diamond score lines
    if (!flashWhite) {
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
      ctx.lineWidth = 1;
      for (const ox of [-r * 0.45, -r * 0.18]) {
        ctx.beginPath();
        ctx.moveTo(ox, -r * 0.35);
        ctx.lineTo(ox + r * 0.22, r * 0.35);
        ctx.stroke();
      }
    }

    // Pink cut-face meat slice on right side with white bone center
    ctx.fillStyle = '#fecdd3';
    ctx.beginPath();
    ctx.ellipse(r * 0.34, 0, r * 0.22, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff1f2';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(r * 0.34, 0, r * 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Cute panicked eyes on the Ham!
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-r * 0.22 + s * r * 0.2, -r * 0.14, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-r * 0.22 + s * r * 0.2, -r * 0.14, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number
  ): void {
    const r = Math.min(radius, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('resize', this.boundResize);
    this.container.innerHTML = '';
  }
}
