import type { HudSnapshot, SavedReplay } from '../types';

export type ReplayCameraMode = 'orbit' | 'chase' | 'low_hero' | 'top_map';

export interface ReplayOverlayCallbacks {
  onTogglePlay: () => void;
  onSetSpeed: (speed: number) => void;
  onSeek: (timeSec: number) => void;
  onSetCamera: (mode: ReplayCameraMode) => void;
  onJumpToHighlight: () => void;
  onExit: () => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 2] as const;

const CAMERA_OPTIONS: Array<{ mode: ReplayCameraMode; label: string }> = [
  { mode: 'orbit', label: 'ORBIT' },
  { mode: 'chase', label: 'CHASE' },
  { mode: 'low_hero', label: 'LOW HERO' },
  { mode: 'top_map', label: 'MAP CAM' },
];

function formatClock(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class ReplayOverlay {
  private container: HTMLElement;
  private replay: SavedReplay;
  private callbacks: ReplayOverlayCallbacks;

  private rootEl!: HTMLDivElement;
  private playBtnEl!: HTMLButtonElement;
  private timeLabelEl!: HTMLSpanElement;
  private scrubberEl!: HTMLInputElement;
  private highlightMarkerEl!: HTMLSpanElement;
  private calloutEl!: HTMLDivElement;
  private speedButtons = new Map<number, HTMLButtonElement>();
  private cameraButtons = new Map<ReplayCameraMode, HTMLButtonElement>();

  private duration = 1;
  private isScrubbing = false;
  private lastCalloutId = -1;

  constructor(container: HTMLElement, replay: SavedReplay, callbacks: ReplayOverlayCallbacks) {
    this.container = container;
    this.replay = replay;
    this.callbacks = callbacks;

    const lastFrame = replay.frames[replay.frames.length - 1];
    this.duration = Math.max(0.5, lastFrame?.t ?? 1);

    this.buildDom();
    this.updateHighlightMarker();
  }

  private buildDom(): void {
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'replay-overlay';

    // ── TOP BAR ──────────────────────────────────────────────────────────────
    const topBar = document.createElement('div');
    topBar.className = 'replay-top-bar';
    topBar.innerHTML = `
      <div class="replay-rec-badge">
        <span class="replay-rec-dot"></span>
        <span>🎬 SLOW-MO REPLAY STUDIO • ${escapeHtml(this.replay.stopName.toUpperCase())} • SCORE ${this.replay.score.toLocaleString()}</span>
      </div>
      <div class="replay-top-actions">
        <button type="button" class="replay-pill-btn exit" data-exit="top">✖ EXIT REPLAY</button>
      </div>
    `;
    const topExit = topBar.querySelector('[data-exit="top"]') as HTMLButtonElement;
    topExit.addEventListener('click', () => this.callbacks.onExit());
    this.rootEl.appendChild(topBar);

    // Optional live replay callout toast in center
    this.calloutEl = document.createElement('div');
    this.calloutEl.className = 'hud-callout hidden';
    this.rootEl.appendChild(this.calloutEl);

    // ── BOTTOM VCR / CINEMA TRANSPORT BAR ───────────────────────────────────
    const bar = document.createElement('div');
    bar.className = 'replay-bar';

    const timelineRow = document.createElement('div');
    timelineRow.className = 'replay-timeline-row';

    this.playBtnEl = document.createElement('button');
    this.playBtnEl.type = 'button';
    this.playBtnEl.className = 'replay-pill-btn active';
    this.playBtnEl.textContent = '⏸ PAUSE';
    this.playBtnEl.addEventListener('click', () => this.callbacks.onTogglePlay());

    this.timeLabelEl = document.createElement('span');
    this.timeLabelEl.className = 'replay-time';
    this.timeLabelEl.textContent = `00:00.0 / ${formatClock(this.duration)}`;

    const scrubberWrap = document.createElement('div');
    scrubberWrap.className = 'replay-scrubber-wrap';

    this.scrubberEl = document.createElement('input');
    this.scrubberEl.type = 'range';
    this.scrubberEl.className = 'replay-scrubber';
    this.scrubberEl.min = '0';
    this.scrubberEl.max = String(this.duration);
    this.scrubberEl.step = '0.02';
    this.scrubberEl.value = '0';

    this.scrubberEl.addEventListener('pointerdown', () => {
      this.isScrubbing = true;
    });
    this.scrubberEl.addEventListener('input', () => {
      const target = Number(this.scrubberEl.value);
      this.timeLabelEl.textContent = `${formatClock(target)} / ${formatClock(this.duration)}`;
      this.callbacks.onSeek(target);
    });
    const endScrub = () => {
      this.isScrubbing = false;
    };
    this.scrubberEl.addEventListener('pointerup', endScrub);
    this.scrubberEl.addEventListener('change', endScrub);

    this.highlightMarkerEl = document.createElement('span');
    this.highlightMarkerEl.className = 'replay-highlight-marker';
    this.highlightMarkerEl.textContent = '★';
    this.highlightMarkerEl.title = `Highlight Moment (${formatClock(this.replay.highlightTime)})`;

    scrubberWrap.appendChild(this.scrubberEl);
    scrubberWrap.appendChild(this.highlightMarkerEl);

    timelineRow.appendChild(this.playBtnEl);
    timelineRow.appendChild(scrubberWrap);
    timelineRow.appendChild(this.timeLabelEl);
    bar.appendChild(timelineRow);

    // Controls Row: Speed pills | Camera pills | Highlight & Exit
    const controlsRow = document.createElement('div');
    controlsRow.className = 'replay-controls-row';

    // Speed Group
    const speedGroup = document.createElement('div');
    speedGroup.className = 'replay-group';
    const speedLabel = document.createElement('span');
    speedLabel.className = 'replay-group-label mono';
    speedLabel.textContent = 'SPEED';
    speedGroup.appendChild(speedLabel);

    for (const spd of SPEED_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `replay-pill-btn ${spd === 0.5 ? 'active' : ''}`;
      btn.textContent = `${spd}x`;
      btn.addEventListener('click', () => this.callbacks.onSetSpeed(spd));
      this.speedButtons.set(spd, btn);
      speedGroup.appendChild(btn);
    }

    // Camera Group
    const camGroup = document.createElement('div');
    camGroup.className = 'replay-group';
    const camLabel = document.createElement('span');
    camLabel.className = 'replay-group-label mono';
    camLabel.textContent = 'CAM';
    camGroup.appendChild(camLabel);

    for (const cam of CAMERA_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `replay-pill-btn ${cam.mode === 'orbit' ? 'active' : ''}`;
      btn.textContent = cam.label;
      btn.addEventListener('click', () => this.callbacks.onSetCamera(cam.mode));
      this.cameraButtons.set(cam.mode, btn);
      camGroup.appendChild(btn);
    }

    // Highlight & Exit Group
    const actionGroup = document.createElement('div');
    actionGroup.className = 'replay-group';

    const hlBtn = document.createElement('button');
    hlBtn.type = 'button';
    hlBtn.className = 'replay-pill-btn highlight';
    hlBtn.textContent = '⚡ JUMP TO HIGHLIGHT';
    hlBtn.addEventListener('click', () => this.callbacks.onJumpToHighlight());

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'replay-pill-btn exit';
    exitBtn.textContent = '✖ EXIT REPLAY';
    exitBtn.addEventListener('click', () => this.callbacks.onExit());

    actionGroup.appendChild(hlBtn);
    actionGroup.appendChild(exitBtn);

    controlsRow.appendChild(speedGroup);
    controlsRow.appendChild(camGroup);
    controlsRow.appendChild(actionGroup);
    bar.appendChild(controlsRow);

    this.rootEl.appendChild(bar);
    this.container.appendChild(this.rootEl);
  }

  private updateHighlightMarker(): void {
    const pct =
      this.duration > 0
        ? Math.max(2, Math.min(98, (this.replay.highlightTime / this.duration) * 100))
        : 50;
    this.highlightMarkerEl.style.left = `${pct.toFixed(1)}%`;
  }

  public update(snapshot: HudSnapshot): void {
    const rs = snapshot.replayState;
    if (rs) {
      if (rs.duration > 0 && Math.abs(rs.duration - this.duration) > 0.05) {
        this.duration = rs.duration;
        this.scrubberEl.max = String(this.duration);
        this.updateHighlightMarker();
      }

      this.playBtnEl.textContent = rs.playing ? '⏸ PAUSE' : '▶ PLAY';
      this.playBtnEl.classList.toggle('active', rs.playing);

      if (!this.isScrubbing) {
        this.scrubberEl.value = String(Math.max(0, Math.min(this.duration, rs.time)));
        this.timeLabelEl.textContent = `${formatClock(rs.time)} / ${formatClock(this.duration)}`;
      }

      this.speedButtons.forEach((btn, spd) => {
        btn.classList.toggle('active', Math.abs(rs.speed - spd) < 0.05);
      });

      this.cameraButtons.forEach((btn, mode) => {
        btn.classList.toggle('active', rs.cameraMode === mode);
      });
    }

    if (snapshot.lastCallout && snapshot.lastCallout.id !== this.lastCalloutId) {
      this.lastCalloutId = snapshot.lastCallout.id;
      this.calloutEl.style.setProperty('--callout-color', snapshot.lastCallout.color || '#ffd426');
      this.calloutEl.textContent = `${snapshot.lastCallout.emoji} ${snapshot.lastCallout.text}`;
      this.calloutEl.classList.remove('hidden');
      this.calloutEl.style.animation = 'none';
      void this.calloutEl.offsetWidth;
      this.calloutEl.style.animation = '';
    }
  }

  public dispose(): void {
    this.rootEl.remove();
  }
}
