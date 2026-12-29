import type { HudSnapshot, RunResult, SavedReplay, TrickDir } from '../types';

export interface GameHUDCallbacks {
  onPauseToggle: () => void;
  onExitToMap: () => void;
  onToggleMusic: () => void;
  onJump: () => void;
  onDeployBoard?: () => void;
  onUseItem?: (dir?: 'forward' | 'backward') => void;
  onAcceptContinue?: () => void;
  onDeclineContinue?: () => void;
  onTrickDir: (dir: TrickDir) => void;
  onShortcut: (key: string) => void;
  onSnatch: () => void;
  onSteer: (dir: -1 | 0 | 1) => void;
  onWatchReplay: (replay: SavedReplay) => void;
  onNextStop: () => void;
  onNextDeeperTier?: () => void;
  onOpenWorkshop: () => void;
  onRestartRun: () => void;
}

export interface ResultsBonusMeta {
  isNewBestScore?: boolean;
  isNewConquest?: boolean;
  tourBonusAwarded?: number;
  nextStopLabel?: string | null;
  nextDeeperLabel?: string | null;
}

function ordinalPlace(place: number): string {
  if (place === 1) return '1ST';
  if (place === 2) return '2ND';
  if (place === 3) return '3RD';
  return `${place}TH`;
}

function formatRunTime(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return mins > 0
    ? `${mins}:${String(whole).padStart(2, '0')}.${tenths}`
    : `${whole}.${tenths}s`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Ultra-clean, minimal floating HUD designed for full-screen Tap & Swipe play.
 * Keeps 90%+ of the viewport completely open across mobile, preview panes, and desktop.
 */
export class GameHUD {
  private container: HTMLElement;
  private callbacks: GameHUDCallbacks;

  private rootEl!: HTMLDivElement;
  private slowMoFxEl!: HTMLDivElement;
  private resultsOverlayEl!: HTMLDivElement;
  private continueOverlayEl!: HTMLDivElement;
  private continueNumEl!: HTMLDivElement;
  private continueReasonEl!: HTMLDivElement;

  // Slim Top Bar Elements
  private rankPosEl!: HTMLSpanElement;
  private speedValEl!: HTMLSpanElement;
  private boardChipBtn!: HTMLButtonElement;
  private boardChipTextEl!: HTMLSpanElement;
  private boardChipBarEl!: HTMLDivElement;
  private itemChipBtn!: HTMLButtonElement;
  private chaserChipEl!: HTMLSpanElement;

  private gpsShieldEl!: HTMLSpanElement;
  private gpsZoneEl!: HTMLSpanElement;
  private gpsDistEl!: HTMLSpanElement;
  private gpsProgressFillEl!: HTMLDivElement;
  private gpsDotsEl!: HTMLDivElement;

  private cashValEl!: HTMLSpanElement;
  private scoreValEl!: HTMLSpanElement;
  private coinStreakEl!: HTMLSpanElement;
  private comboBadgeEl!: HTMLSpanElement;
  private musicBtnEl!: HTMLButtonElement;
  private pauseBtnEl!: HTMLButtonElement;

  // Brief transparent start countdown & tiny corner snatch/attack triggers (ZERO text popups!)
  private countdownEl!: HTMLDivElement;
  private rivalPromptBtn!: HTMLButtonElement;
  private attackDockEl!: HTMLDivElement;

  // Diff caches
  private lastPlaceText = '';
  private lastSpeed = -1;
  private lastBoardKey = '';
  private lastBoardPct = -1;
  private lastItemKey = '';
  private lastChaserKey = '';
  private lastContinueKey = '';
  private lastStopId = '';
  private lastZoneText = '';
  private lastDistMeters = -1;
  private lastCheckpointCount = -1;
  private lastCheckpointIndex = -1;
  private lastCash = -1;
  private lastScore = -1;
  private lastComboCount = -1;
  private lastCoinStreak = -1;
  private lastCountdownKey = '';
  private currentResultReplay: SavedReplay | null = null;

  constructor(container: HTMLElement, callbacks: GameHUDCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.buildDom();
  }

  private buildDom(): void {
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'game-hud game-hud-minimal game-hud-ghost';

    // Cinematic Slow-Mo Glow Frame
    this.slowMoFxEl = document.createElement('div');
    this.slowMoFxEl.className = 'hud-slowmo-fx';
    this.rootEl.appendChild(this.slowMoFxEl);

    // ── SINGLE-ROW TRANSPARENT TOP STRIP (Zero blocking boxes anywhere!) ───
    const topBar = document.createElement('div');
    topBar.className = 'hud-slim-bar';
    topBar.innerHTML = `
      <div class="hud-slim-group hud-slim-left">
        <span class="hud-slim-rank">1ST</span>
        <span class="hud-slim-speed">0 <small>KM/H</small></span>
        <button type="button" class="hud-slim-board" title="Earned Surfboards (0 / 333) • Double-tap to ride for 9s">
          <span class="hud-slim-board-text">🪧 0/333</span>
          <div class="hud-slim-board-track"><div class="hud-slim-board-fill"></div></div>
        </button>
        <button type="button" class="hud-slim-item hidden" title="Tap or press X to Throw / Drop in your lane">⚡ THROW</button>
        <span class="hud-slim-chaser hidden" title="Outrun the pursuer without stumbling again!">🚓 6.0s</span>
      </div>

      <div class="hud-slim-gps">
        <div class="hud-slim-gps-row">
          <span class="hud-slim-shield">I-95</span>
          <span class="hud-slim-zone">ZONE 1</span>
          <span class="hud-slim-dist">0 m</span>
        </div>
        <div class="hud-slim-progress-track">
          <div class="hud-slim-progress-fill"></div>
          <div class="hud-slim-dots"></div>
        </div>
      </div>

      <div class="hud-slim-group hud-slim-right">
        <span class="hud-slim-cash">$0</span>
        <span class="hud-slim-score">0</span>
        <span class="hud-slim-streak hidden">🪙×3</span>
        <span class="hud-slim-combo hidden">×2</span>
        <button type="button" class="hud-slim-icon hud-music-btn" title="Toggle Music" aria-label="Toggle Music">🎵</button>
        <button type="button" class="hud-slim-icon hud-pause-btn" title="Pause" aria-label="Pause">⏸</button>
      </div>
    `;

    this.rankPosEl = topBar.querySelector('.hud-slim-rank') as HTMLSpanElement;
    this.speedValEl = topBar.querySelector('.hud-slim-speed') as HTMLSpanElement;
    this.boardChipBtn = topBar.querySelector('.hud-slim-board') as HTMLButtonElement;
    this.boardChipTextEl = topBar.querySelector('.hud-slim-board-text') as HTMLSpanElement;
    this.boardChipBarEl = topBar.querySelector('.hud-slim-board-fill') as HTMLDivElement;
    this.itemChipBtn = topBar.querySelector('.hud-slim-item') as HTMLButtonElement;
    this.chaserChipEl = topBar.querySelector('.hud-slim-chaser') as HTMLSpanElement;

    this.gpsShieldEl = topBar.querySelector('.hud-slim-shield') as HTMLSpanElement;
    this.gpsZoneEl = topBar.querySelector('.hud-slim-zone') as HTMLSpanElement;
    this.gpsDistEl = topBar.querySelector('.hud-slim-dist') as HTMLSpanElement;
    this.gpsProgressFillEl = topBar.querySelector('.hud-slim-progress-fill') as HTMLDivElement;
    this.gpsDotsEl = topBar.querySelector('.hud-slim-dots') as HTMLDivElement;

    this.cashValEl = topBar.querySelector('.hud-slim-cash') as HTMLSpanElement;
    this.scoreValEl = topBar.querySelector('.hud-slim-score') as HTMLSpanElement;
    this.coinStreakEl = topBar.querySelector('.hud-slim-streak') as HTMLSpanElement;
    this.comboBadgeEl = topBar.querySelector('.hud-slim-combo') as HTMLSpanElement;
    this.musicBtnEl = topBar.querySelector('.hud-music-btn') as HTMLButtonElement;
    this.pauseBtnEl = topBar.querySelector('.hud-pause-btn') as HTMLButtonElement;

    this.boardChipBtn.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.callbacks.onDeployBoard?.();
    });
    this.itemChipBtn.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.callbacks.onUseItem?.();
    });
    this.musicBtnEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    this.musicBtnEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onToggleMusic();
    });
    this.pauseBtnEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    this.pauseBtnEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.callbacks.onPauseToggle();
    });

    this.rootEl.appendChild(topBar);

    // ── SUBTLE GHOST COUNTDOWN ONLY (Vanishes immediately when racing starts) ─
    const center = document.createElement('div');
    center.className = 'hud-center-alerts hud-center-countdown-only';

    this.countdownEl = document.createElement('div');
    this.countdownEl.className = 'hud-countdown hidden';
    center.appendChild(this.countdownEl);

    this.rootEl.appendChild(center);

    // ── TINY TRANSPARENT BOTTOM-RIGHT SNATCH ICON (Only beside a rival) ─────
    this.rivalPromptBtn = document.createElement('button');
    this.rivalPromptBtn.type = 'button';
    this.rivalPromptBtn.className = 'hud-corner-snatch hidden';
    this.rivalPromptBtn.innerHTML = `⚡`;
    this.rivalPromptBtn.title = 'Snatch Rival Bag';
    this.rivalPromptBtn.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      this.callbacks.onSnatch();
    });
    this.rootEl.appendChild(this.rivalPromptBtn);

    // ── TRANSPARENT CORNER SAME-LANE ATTACK DOCK (Only visible when holding an item!) ─
    this.attackDockEl = document.createElement('div');
    this.attackDockEl.className = 'hud-attack-dock hidden';
    this.attackDockEl.innerHTML = `
      <button type="button" class="hud-attack-btn fwd" data-atk="forward" title="Throw Forward in Same Lane [X / F]">
        <span>⬆️</span><small>THROW</small>
      </button>
      <button type="button" class="hud-attack-btn back" data-atk="backward" title="Drop Behind in Same Lane [C / V]">
        <span>⬇️</span><small>DROP</small>
      </button>
    `;
    this.attackDockEl.addEventListener('pointerdown', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-atk]');
      if (!btn) return;
      ev.stopPropagation();
      ev.preventDefault();
      const dir = btn.dataset.atk === 'backward' ? 'backward' : 'forward';
      this.callbacks.onUseItem?.(dir);
    });
    this.rootEl.appendChild(this.attackDockEl);

    // ── 10-SECOND CONTINUE COUNTDOWN OVERLAY (Ready for Ad / Pay Option!) ───
    this.continueOverlayEl = document.createElement('div');
    this.continueOverlayEl.className = 'continue-overlay hidden';
    this.continueOverlayEl.innerHTML = `
      <div class="continue-card">
        <div class="continue-kicker">CRASHED • CONTINUE?</div>
        <div class="continue-reason" data-cont-reason>💥 DIRECT BARRIER CRASH!</div>
        <div class="continue-timer display-font" data-cont-num>10</div>
        <div class="continue-sub">Free Beta Continue (Ad / Pay Option Slot Ready)</div>
        <div class="continue-actions">
          <button type="button" class="results-btn primary" data-cont-act="accept">🔥 CONTINUE NOW</button>
          <button type="button" class="results-btn" data-cont-act="decline">🏁 END RUN</button>
        </div>
      </div>
    `;
    this.continueNumEl = this.continueOverlayEl.querySelector('[data-cont-num]') as HTMLDivElement;
    this.continueReasonEl = this.continueOverlayEl.querySelector('[data-cont-reason]') as HTMLDivElement;
    this.continueOverlayEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-cont-act]');
      if (!btn) return;
      if (btn.dataset.contAct === 'accept') {
        this.callbacks.onAcceptContinue?.();
      } else if (btn.dataset.contAct === 'decline') {
        this.callbacks.onDeclineContinue?.();
      }
    });

    // ── POST-RACE RESULTS OVERLAY ────────────────────────────────────────────
    this.resultsOverlayEl = document.createElement('div');
    this.resultsOverlayEl.className = 'results-overlay hidden';
    this.resultsOverlayEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-res-act]');
      if (!btn) return;
      const act = btn.dataset.resAct;
      if (act === 'replay' && this.currentResultReplay) {
        this.callbacks.onWatchReplay(this.currentResultReplay);
      } else if (act === 'next') {
        this.callbacks.onNextStop();
      } else if (act === 'deeper') {
        this.callbacks.onNextDeeperTier?.();
      } else if (act === 'restart') {
        this.callbacks.onRestartRun();
      } else if (act === 'workshop') {
        this.callbacks.onOpenWorkshop();
      } else if (act === 'map') {
        this.callbacks.onExitToMap();
      }
    });

    this.container.appendChild(this.rootEl);
    this.container.appendChild(this.continueOverlayEl);
    this.container.appendChild(this.resultsOverlayEl);
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicBtnEl.textContent = enabled ? '🎵' : '🔇';
    this.musicBtnEl.classList.toggle('muted', !enabled);
  }

  public setPaused(paused: boolean): void {
    this.pauseBtnEl.textContent = paused ? '▶' : '⏸';
  }

  public update(snapshot: HudSnapshot): void {
    // 1. Slow-Mo Glow Frame
    const slowMoVisual = snapshot.slowMoActive || snapshot.phase === 'win_slowmo';
    this.slowMoFxEl.classList.toggle('active', slowMoVisual);

    // 1b. 10-Second Continue Countdown Overlay
    const showContinue = snapshot.phase === 'continue_prompt';
    const contSec = Math.max(0, Math.ceil(snapshot.continueSecondsLeft ?? 10));
    const contKey = showContinue ? `Y:${contSec}:${snapshot.continueReason}` : 'N';
    if (contKey !== this.lastContinueKey) {
      this.lastContinueKey = contKey;
      this.continueOverlayEl.classList.toggle('hidden', !showContinue);
      if (showContinue) {
        this.continueNumEl.textContent = String(contSec);
        this.continueReasonEl.textContent = snapshot.continueReason || '💥 OBSTACLE CRASH!';
      }
    }

    // 2. Slim Top-Left: Place, Speed, Compact Board Chip, Item Chip, Chaser Warning
    const placeText = ordinalPlace(snapshot.place);
    if (placeText !== this.lastPlaceText) {
      this.lastPlaceText = placeText;
      this.rankPosEl.textContent = placeText;
    }

    const speedRounded = Math.max(0, Math.round(snapshot.speedKmh));
    if (speedRounded !== this.lastSpeed) {
      this.lastSpeed = speedRounded;
      this.speedValEl.innerHTML = `${speedRounded} <small>KM/H</small>`;
    }

    const boardActive = Boolean(snapshot.boardActive);
    const specialBoard = snapshot.specialBoardType ?? 'normal';
    const boardsCollected = Math.max(0, Math.min(333, Math.floor(snapshot.boardsCollected ?? 0)));
    const boardShieldReady = Boolean(snapshot.boardShieldReady);
    const boardTimeLeft = Math.max(0, snapshot.boardTimeLeft ?? 0);
    const boardMaxTime = Math.max(0.01, snapshot.boardMaxTime ?? 9);
    const boardKey = boardActive
      ? `S:${specialBoard}:${boardTimeLeft.toFixed(1)}:${boardsCollected}:${boardShieldReady ? 1 : 0}`
      : `F:${boardsCollected}`;
    if (boardKey !== this.lastBoardKey) {
      this.lastBoardKey = boardKey;
      this.boardChipBtn.classList.toggle('active', boardActive);
      this.boardChipBtn.classList.toggle('ready', !boardActive && boardsCollected > 0);
      this.boardChipBtn.title = `Earned Surfboards: ${boardsCollected} / 333 • Double-tap to ride for 9s`;
      const specialIcon =
        specialBoard === 'jet'
          ? '🚀'
          : specialBoard === 'glide'
            ? '🪂'
            : specialBoard === 'speed'
              ? '⚡'
              : '🏄';
      this.boardChipTextEl.textContent = boardActive
        ? `${specialIcon} ${boardTimeLeft.toFixed(1)}s · ${boardsCollected}${boardShieldReady ? ' 🛡️' : ''}`
        : `🪧 ${boardsCollected}/333`;
    }
    const boardPct = boardActive
      ? Math.max(0, Math.min(100, Math.round((boardTimeLeft / boardMaxTime) * 100)))
      : 0;
    if (boardPct !== this.lastBoardPct) {
      this.lastBoardPct = boardPct;
      this.boardChipBarEl.style.width = `${boardPct}%`;
    }

    const item = snapshot.heldItem;
    const itemKey = item ? `${item.type}:${item.action}` : 'none';
    if (itemKey !== this.lastItemKey) {
      this.lastItemKey = itemKey;
      if (item) {
        this.itemChipBtn.textContent = `${item.emoji} [X]⬆️ [C]⬇️`;
        this.itemChipBtn.classList.remove('hidden');
        this.attackDockEl.classList.remove('hidden');
      } else {
        this.itemChipBtn.classList.add('hidden');
        this.attackDockEl.classList.add('hidden');
      }
    }

    const chaser = snapshot.chaserActive;
    const stumbleSec = Math.max(0, snapshot.stumbleWindowLeft ?? 0);
    const chaserKey = chaser && stumbleSec > 0 ? `${chaser}:${stumbleSec.toFixed(1)}` : 'none';
    if (chaserKey !== this.lastChaserKey) {
      this.lastChaserKey = chaserKey;
      if (chaser && stumbleSec > 0) {
        const icon = chaser === 'police' ? '🚓' : chaser === 'dog' ? '🐕' : '🐉';
        this.chaserChipEl.textContent = `${icon} ${stumbleSec.toFixed(1)}s`;
        this.chaserChipEl.classList.remove('hidden');
      } else {
        this.chaserChipEl.classList.add('hidden');
      }
    }

    // 3. Slim Center GPS Progress Bar
    if (snapshot.stop.id !== this.lastStopId) {
      this.lastStopId = snapshot.stop.id;
      this.gpsShieldEl.textContent = snapshot.stop.highway;
    }

    const shortZone = snapshot.courseZoneName
      ? snapshot.courseZoneName.replace(/^ZONE \d+ • /i, '')
      : snapshot.stop.city.toUpperCase();
    if (shortZone !== this.lastZoneText) {
      this.lastZoneText = shortZone;
      this.gpsZoneEl.textContent = shortZone;
    }

    const distMeters = Math.max(0, Math.round(snapshot.distanceLeft));
    if (distMeters !== this.lastDistMeters) {
      this.lastDistMeters = distMeters;
      this.gpsDistEl.textContent = `${distMeters.toLocaleString()}m`;
    }

    const pct = Math.max(0, Math.min(100, snapshot.progress * 100));
    this.gpsProgressFillEl.style.width = `${pct.toFixed(1)}%`;

    const totalCp = Math.max(2, snapshot.totalCheckpoints);
    if (totalCp !== this.lastCheckpointCount || snapshot.checkpointIndex !== this.lastCheckpointIndex) {
      this.lastCheckpointCount = totalCp;
      this.lastCheckpointIndex = snapshot.checkpointIndex;
      const snatchIdx = Math.max(1, Math.floor(totalCp * 0.6));
      let dotsHtml = '';
      for (let i = 0; i < totalCp; i++) {
        const reached = i <= snapshot.checkpointIndex;
        const isSnatch = i === snatchIdx;
        dotsHtml += `<span class="gps-checkpoint-dot ${reached ? 'reached' : ''} ${isSnatch ? 'snatch' : ''}"></span>`;
      }
      this.gpsDotsEl.innerHTML = dotsHtml;
    }

    // 4. Slim Top-Right: Cash, Score, Coin Streak, Combo
    const cashVal = Math.max(0, Math.round(snapshot.cash));
    if (cashVal !== this.lastCash) {
      this.lastCash = cashVal;
      this.cashValEl.textContent = `$${cashVal.toLocaleString()}`;
    }

    const scoreVal = Math.max(0, Math.round(snapshot.score));
    if (scoreVal !== this.lastScore) {
      this.lastScore = scoreVal;
      this.scoreValEl.textContent = scoreVal.toLocaleString();
    }

    const coinStreak = Math.max(0, Math.floor(snapshot.coinStreak ?? 0));
    if (coinStreak !== this.lastCoinStreak) {
      this.lastCoinStreak = coinStreak;
      if (coinStreak >= 3) {
        this.coinStreakEl.textContent = `🪙×${coinStreak}`;
        this.coinStreakEl.classList.remove('hidden');
      } else {
        this.coinStreakEl.classList.add('hidden');
      }
    }

    if (snapshot.comboCount !== this.lastComboCount) {
      this.lastComboCount = snapshot.comboCount;
      if (snapshot.comboCount >= 2) {
        this.comboBadgeEl.textContent = `×${snapshot.comboCount}`;
        this.comboBadgeEl.classList.remove('hidden');
      } else {
        this.comboBadgeEl.classList.add('hidden');
      }
    }

    // 5. Brief Ghost Countdown (only before GO!)
    if (snapshot.phase === 'countdown') {
      const label = snapshot.countdownValue > 0 ? String(Math.ceil(snapshot.countdownValue)) : 'GO!';
      if (label !== this.lastCountdownKey) {
        this.lastCountdownKey = label;
        this.countdownEl.textContent = label;
        this.countdownEl.classList.remove('hidden');
        this.countdownEl.style.animation = 'none';
        void this.countdownEl.offsetWidth;
        this.countdownEl.style.animation = '';
      }
    } else if (this.lastCountdownKey !== '') {
      this.lastCountdownKey = '';
      this.countdownEl.classList.add('hidden');
    }

    // 6. Tiny Transparent Snatch Icon (only when right beside a rival)
    const showRivalPrompt =
      snapshot.nearbyRivalSnatchable &&
      (snapshot.phase === 'racing' || snapshot.phase === 'snatch_zone');
    this.rivalPromptBtn.classList.toggle('hidden', !showRivalPrompt);
  }

  public showResults(result: RunResult, meta: ResultsBonusMeta = {}): void {
    this.currentResultReplay = result.replay;
    const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    const placeLabel = `${ordinalPlace(result.place)} / ${result.totalRacers}`;
    const relicText = result.relicSnatched ? `🏆 ${result.stop.relicName}` : 'Not Snatched';
    const nextBtnLabel = meta.nextStopLabel
      ? `➡️ FOLLOW MAP: ${meta.nextStopLabel.toUpperCase()}`
      : '➡️ FOLLOW MAP: NEXT STOP';
    const deeperBtnHtml = meta.nextDeeperLabel
      ? `<button type="button" class="results-btn results-btn-wide" data-res-act="deeper">🔥 GO DEEPER: ${escapeHtml(meta.nextDeeperLabel.toUpperCase())}</button>`
      : '';

    const tourBanner =
      meta.tourBonusAwarded && meta.tourBonusAwarded > 0
        ? `<div class="results-tour-bonus">🏆 TOUR BOARD COMPLETE! +$${meta.tourBonusAwarded.toLocaleString()} BONUS!</div>`
        : '';

    const recordBadge = meta.isNewConquest
      ? `<div class="results-new-best">🌟 RACE #${result.stop.raceNumber ?? 1}/500 CLEARED!</div>`
      : meta.isNewBestScore
        ? `<div class="results-new-best">🔥 NEW PERSONAL BEST SCORE!</div>`
        : '';

    this.resultsOverlayEl.innerHTML = `
      <div class="results-card">
        <div class="results-header">
          <div>
            <div class="results-kicker">🏁 RACE #${result.stop.raceNumber ?? 1}/500 • ${escapeHtml(result.stop.categoryEmoji ?? '🌅')} ${escapeHtml((result.stop.categoryName ?? 'Sunset Cruiser').toUpperCase())} • ${escapeHtml(result.stop.highway)}</div>
            <h2 class="results-title">${escapeHtml(result.stop.name)}</h2>
          </div>
          <div class="results-rank-badge">${escapeHtml(result.rank)}</div>
        </div>

        <div class="results-stars-row">
          <span class="results-stars">${stars}</span>
          <span class="results-place-pill">PLACE: ${placeLabel}</span>
          <span class="results-place-pill">TIME: ${formatRunTime(result.timeSeconds)}</span>
        </div>

        ${tourBanner}
        ${recordBadge}

        <div class="results-cash-hero">
          <div class="results-cash-label">TOTAL CASH EARNED</div>
          <div class="results-cash-amount">+$${result.cashEarned.toLocaleString()}</div>
        </div>

        <div class="results-stats-grid">
          <div class="res-stat">
            <div class="res-stat-label">FINAL SCORE</div>
            <div class="res-stat-val cyan">${result.score.toLocaleString()}</div>
          </div>
          <div class="res-stat">
            <div class="res-stat-label">TRICKS / BEST COMBO</div>
            <div class="res-stat-val gold">${result.tricksLanded} / ${result.bestCombo}x</div>
          </div>
          <div class="res-stat">
            <div class="res-stat-label">LOOT / RIVALS SNATCHED</div>
            <div class="res-stat-val emerald">${result.lootSnatched} / ${result.rivalsSnatched}</div>
          </div>
          <div class="res-stat">
            <div class="res-stat-label">STATE RELIC</div>
            <div class="res-stat-val">${escapeHtml(relicText)}</div>
          </div>
        </div>

        <div class="results-actions">
          <button type="button" class="results-btn results-btn-primary results-btn-wide" data-res-act="replay">
            🎬 WATCH SLOW-MO REPLAY
          </button>
          <button type="button" class="results-btn results-btn-next results-btn-wide" data-res-act="next">
            ${escapeHtml(nextBtnLabel)}
          </button>
          ${deeperBtnHtml}
          <button type="button" class="results-btn" data-res-act="restart">🔄 RACE AGAIN</button>
          <button type="button" class="results-btn" data-res-act="workshop">🛒 GEAR SHOP</button>
          <button type="button" class="results-btn results-btn-wide" data-res-act="map">🗺️ USA &amp; MEXICO MAP</button>
        </div>
      </div>
    `;

    this.resultsOverlayEl.classList.remove('hidden');
  }

  public hideResults(): void {
    this.resultsOverlayEl.classList.add('hidden');
  }

  public dispose(): void {
    this.rootEl.remove();
    this.continueOverlayEl.remove();
    this.resultsOverlayEl.remove();
  }
}
