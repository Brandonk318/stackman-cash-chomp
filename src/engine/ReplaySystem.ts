import type { EquippedGear, ReplayFrame, SavedReplay, TrickAnimType } from '../types';

export type ReplayCameraMode = 'orbit' | 'chase' | 'low_hero' | 'top_map';

export interface ReplayPlaybackState {
  playing: boolean;
  time: number;
  duration: number;
  speed: number;
  cameraMode: ReplayCameraMode;
}

const TARGET_SAMPLE_INTERVAL = 1 / 30; // 30Hz target
const SAMPLE_TOLERANCE = 0.002; // Keeps 60Hz callers locked smoothly to every 2nd frame (~30Hz)
const EVENT_MIN_INTERVAL = 0.012; // Allow capturing key discrete transitions slightly sooner
const MAX_FRAMES = 2400; // 80 seconds max at 30Hz

const CAMERA_MODES: readonly ReplayCameraMode[] = ['orbit', 'chase', 'low_hero', 'top_map'];

const BIG_TRICK_ANIMS: ReadonlySet<TrickAnimType> = new Set<TrickAnimType>([
  'double_flip',
  'corkscrew',
  'superman',
  'spin720',
  'vortex1080',
  'crown_flex',
]);

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((b - a) % twoPi + twoPi * 1.5) % twoPi - Math.PI;
  if (diff < -Math.PI) diff += twoPi;
  return a + diff * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function cloneFrame(frame: ReplayFrame, tOverride?: number): ReplayFrame {
  return {
    t: tOverride !== undefined ? tOverride : frame.t,
    px: frame.px,
    py: frame.py,
    pz: frame.pz,
    rx: frame.rx,
    ry: frame.ry,
    rz: frame.rz,
    boardTilt: frame.boardTilt,
    boardActive: typeof frame.boardActive === 'boolean' ? frame.boardActive : true,
    speed: frame.speed,
    airborne: frame.airborne,
    animType: frame.animType,
    animProgress: frame.animProgress,
    flameBoost: frame.flameBoost,
    inSnatchZone: frame.inSnatchZone,
    isHighlight: frame.isHighlight,
    rivals: frame.rivals.map((r) => ({ x: r.x, y: r.y, z: r.z, hasBag: r.hasBag })),
    callout: frame.callout,
  };
}

function scoreHighlightFrame(frame: ReplayFrame): number {
  let score = 0;

  if (frame.isHighlight) score += 60;
  if (frame.animType === 'win_dance') score += 50;
  if (frame.animType === 'board_deploy') score += 18;

  if (
    frame.animType !== 'run' &&
    frame.animType !== 'surf' &&
    frame.animType !== 'crouch' &&
    frame.animType !== 'roll' &&
    frame.animType !== 'slide_front' &&
    frame.animType !== 'slide_back' &&
    frame.animType !== 'board_deploy' &&
    frame.animType !== 'bail' &&
    frame.animType !== 'win_dance'
  ) {
    score += 24;
    if (BIG_TRICK_ANIMS.has(frame.animType)) {
      score += 14;
    }
  }

  if (frame.airborne) {
    // Reward Mega-Ramp Big Air height strongly
    score += 10 + Math.min(30, Math.max(0, frame.py) * 2.5);
  }

  score += clamp(frame.flameBoost, 0, 2) * 14;
  if (frame.inSnatchZone) score += 12;
  if (frame.callout) score += 12;
  score += Math.min(10, Math.max(0, frame.speed) * 0.05);

  return score;
}

export class ReplayRecorder {
  private recording = false;
  private stopId = '';
  private stopName = '';
  private equipped: EquippedGear = {
    crewId: '',
    bodyColorId: '',
    hairId: '',
    shadesId: '',
    jacketId: '',
    boardId: '',
  };
  private frames: ReplayFrame[] = [];
  private baseTime: number | null = null;
  private lastCaptureTime = -Infinity;
  private lastAnimType: ReplayFrame['animType'] | null = null;
  private lastCallout: string | undefined = undefined;
  private lastWasHighlight = false;
  private bestHighlightScore = -1;
  private highlightTime = 0;

  public start(stopId: string, stopName: string, equipped: EquippedGear): void {
    this.stopId = stopId;
    this.stopName = stopName;
    this.equipped = { ...equipped };
    this.frames = [];
    this.baseTime = null;
    this.lastCaptureTime = -Infinity;
    this.lastAnimType = null;
    this.lastCallout = undefined;
    this.lastWasHighlight = false;
    this.bestHighlightScore = -1;
    this.highlightTime = 0;
    this.recording = true;
  }

  public capture(frame: ReplayFrame): void {
    if (!this.recording) return;
    if (this.frames.length >= MAX_FRAMES) return;

    const rawT = Number.isFinite(frame.t) ? frame.t : 0;
    if (this.baseTime === null) {
      this.baseTime = rawT;
    }
    const normalizedT = Math.max(0, rawT - this.baseTime);

    // Ensure non-decreasing timestamps
    if (this.frames.length > 0 && normalizedT < this.frames[this.frames.length - 1].t) {
      return;
    }

    // Track peak highlight moment even between throttled frames
    const hScore = scoreHighlightFrame(frame);
    if (hScore > this.bestHighlightScore) {
      this.bestHighlightScore = hScore;
      this.highlightTime = normalizedT;
    }

    const elapsedSinceLast = normalizedT - this.lastCaptureTime;
    const isDiscreteEvent =
      (frame.isHighlight && !this.lastWasHighlight) ||
      (frame.callout !== undefined && frame.callout !== this.lastCallout) ||
      (this.lastAnimType !== null &&
        frame.animType !== this.lastAnimType &&
        (frame.animType === 'win_dance' || frame.animType === 'bail'));

    const shouldCapture =
      this.frames.length === 0 ||
      elapsedSinceLast >= TARGET_SAMPLE_INTERVAL - SAMPLE_TOLERANCE ||
      (isDiscreteEvent && elapsedSinceLast >= EVENT_MIN_INTERVAL);

    if (!shouldCapture) return;

    this.frames.push(cloneFrame(frame, normalizedT));
    this.lastCaptureTime = normalizedT;
    this.lastAnimType = frame.animType;
    this.lastCallout = frame.callout;
    this.lastWasHighlight = frame.isHighlight;
  }

  public finalize(score: number, place: number): SavedReplay {
    this.recording = false;

    const duration = this.frames.length > 0 ? this.frames[this.frames.length - 1].t : 0;
    const resolvedHighlight =
      this.bestHighlightScore > 0
        ? clamp(this.highlightTime, 0, duration)
        : duration * 0.7;

    const id = `replay_${this.stopId || 'run'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    return {
      id,
      stopId: this.stopId,
      stopName: this.stopName,
      score,
      place,
      timestamp: Date.now(),
      equipped: { ...this.equipped },
      frames: this.frames,
      highlightTime: resolvedHighlight,
    };
  }

  public isRecording(): boolean {
    return this.recording;
  }

  public getFrameCount(): number {
    return this.frames.length;
  }
}

export class ReplayPlayer {
  private replay: SavedReplay | null = null;
  private playing = false;
  private time = 0;
  private duration = 0;
  private speed = 1;
  private cameraMode: ReplayCameraMode = 'orbit';

  public load(replay: SavedReplay): void {
    this.replay = replay;
    const frames = replay.frames;
    this.duration = frames.length > 0 ? Math.max(0, frames[frames.length - 1].t) : 0;
    this.time = 0;
    this.speed = 1;
    this.playing = frames.length > 0;
  }

  public play(): void {
    if (!this.replay || this.replay.frames.length === 0) return;
    this.playing = true;
  }

  public pause(): void {
    this.playing = false;
  }

  public togglePlay(): void {
    if (!this.replay || this.replay.frames.length === 0) return;
    this.playing = !this.playing;
  }

  public seek(timeSec: number): void {
    const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
    this.time = clamp(safeTime, 0, this.duration);
  }

  public jumpToHighlight(): void {
    if (!this.replay) return;
    // Start slightly ahead of the peak highlight moment so the lead-up plays smoothly
    const leadIn = this.duration > 1.5 ? 0.75 : 0;
    this.time = clamp(this.replay.highlightTime - leadIn, 0, this.duration);
  }

  public setSpeed(speed: number): void {
    if (!Number.isFinite(speed) || speed <= 0) return;
    this.speed = clamp(speed, 0.1, 4);
  }

  public setCameraMode(mode: ReplayCameraMode): void {
    this.cameraMode = mode;
  }

  public cycleCameraMode(): ReplayCameraMode {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    const nextIdx = (idx + 1) % CAMERA_MODES.length;
    this.cameraMode = CAMERA_MODES[nextIdx];
    return this.cameraMode;
  }

  public update(dt: number): ReplayFrame | null {
    if (!this.replay || this.replay.frames.length === 0) return null;

    if (this.playing && this.duration > 0 && Number.isFinite(dt) && dt > 0) {
      this.time += dt * this.speed;
      if (this.time > this.duration) {
        this.time = this.time % this.duration;
      }
    }

    return this.sampleAt(this.time);
  }

  public getCurrentFrame(): ReplayFrame | null {
    if (!this.replay || this.replay.frames.length === 0) return null;
    return this.sampleAt(this.time);
  }

  public getReplay(): SavedReplay | null {
    return this.replay;
  }

  public getState(): ReplayPlaybackState {
    return {
      playing: this.playing,
      time: this.time,
      duration: this.duration,
      speed: this.speed,
      cameraMode: this.cameraMode,
    };
  }

  private sampleAt(time: number): ReplayFrame {
    const frames = this.replay!.frames;
    const count = frames.length;

    if (count === 1 || time <= frames[0].t) {
      return cloneFrame(frames[0], time);
    }
    if (time >= frames[count - 1].t) {
      return cloneFrame(frames[count - 1], time);
    }

    // Binary search for adjacent keyframes: frames[lo].t <= time <= frames[hi].t
    let lo = 0;
    let hi = count - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (frames[mid].t <= time) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const a = frames[lo];
    const b = frames[hi];
    const span = b.t - a.t;
    const alpha = span > 1e-6 ? clamp((time - a.t) / span, 0, 1) : 0;

    const sameAnim = a.animType === b.animType;
    const useShortestAngle = !sameAnim;

    const rx = useShortestAngle ? lerpAngle(a.rx, b.rx, alpha) : lerp(a.rx, b.rx, alpha);
    const ry = useShortestAngle ? lerpAngle(a.ry, b.ry, alpha) : lerp(a.ry, b.ry, alpha);
    const rz = useShortestAngle ? lerpAngle(a.rz, b.rz, alpha) : lerp(a.rz, b.rz, alpha);

    const animProgress =
      sameAnim && b.animProgress >= a.animProgress
        ? lerp(a.animProgress, b.animProgress, alpha)
        : alpha < 0.5
          ? a.animProgress
          : b.animProgress;

    const rivalCount = Math.max(a.rivals.length, b.rivals.length);
    const rivals: ReplayFrame['rivals'] = [];
    for (let i = 0; i < rivalCount; i++) {
      const ra = a.rivals[i];
      const rb = b.rivals[i];
      if (ra && rb) {
        rivals.push({
          x: lerp(ra.x, rb.x, alpha),
          y: lerp(ra.y, rb.y, alpha),
          z: lerp(ra.z, rb.z, alpha),
          hasBag: alpha < 0.5 ? ra.hasBag : rb.hasBag,
        });
      } else if (ra) {
        rivals.push({ x: ra.x, y: ra.y, z: ra.z, hasBag: ra.hasBag });
      } else if (rb) {
        rivals.push({ x: rb.x, y: rb.y, z: rb.z, hasBag: rb.hasBag });
      }
    }

    return {
      t: time,
      px: lerp(a.px, b.px, alpha),
      py: lerp(a.py, b.py, alpha),
      pz: lerp(a.pz, b.pz, alpha),
      rx,
      ry,
      rz,
      boardTilt: lerp(a.boardTilt, b.boardTilt, alpha),
      boardActive: alpha < 0.5 ? (a.boardActive ?? true) : (b.boardActive ?? true),
      speed: lerp(a.speed, b.speed, alpha),
      airborne: alpha < 0.5 ? a.airborne : b.airborne,
      animType: alpha < 0.5 ? a.animType : b.animType,
      animProgress,
      flameBoost: lerp(a.flameBoost, b.flameBoost, alpha),
      inSnatchZone: alpha < 0.5 ? a.inSnatchZone : b.inSnatchZone,
      isHighlight: alpha < 0.5 ? a.isHighlight : b.isHighlight,
      rivals,
      callout: a.callout ?? b.callout,
    };
  }
}
