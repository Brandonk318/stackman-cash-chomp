export type AudioIntensityMode = 'map' | 'race' | 'snatch' | 'slowmo' | 'win';

interface SectionChordBar {
  bassLow: number;
  bassHigh: number;
  bassFifth: number;
  arp: number[];
  stab: number[];
}

interface MusicalSection {
  name: string;
  vibe: 'kpop' | 'highway_classic';
  chords: SectionChordBar[];
  lead: Array<number | null>;
}

const BASE_BPM = 128;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;
const STEPS_PER_SECTION = 64; // 4 bars x 16 sixteenth notes
const NUM_SECTIONS = 6;
const TOTAL_STEPS = STEPS_PER_SECTION * NUM_SECTIONS; // 384 steps (K-Pop x Highway Classics rotating mix)

// 4 Distinct Catchy Rotating Arcade Soundtrack Sections (64 steps = 4 bars each)
const MUSICAL_SECTIONS: MusicalSection[] = [
  // Section 0 — Neon Ignition Groove (Am -> F -> C -> G)
  {
    name: 'Seoul Neon K-Pop Hook',
    vibe: 'kpop',
    chords: [
      {
        bassLow: 33, // A1
        bassHigh: 45, // A2
        bassFifth: 40, // E2
        arp: [57, 60, 64, 69, 72, 69, 64, 60], // A3 C4 E4 A4 C5
        stab: [57, 60, 64, 69],
      },
      {
        bassLow: 29, // F1
        bassHigh: 41, // F2
        bassFifth: 36, // C2
        arp: [53, 57, 60, 65, 69, 65, 60, 57], // F3 A3 C4 F4 A4
        stab: [53, 57, 60, 65],
      },
      {
        bassLow: 36, // C2
        bassHigh: 48, // C3
        bassFifth: 43, // G2
        arp: [60, 64, 67, 72, 76, 72, 67, 64], // C4 E4 G4 C5 E5
        stab: [60, 64, 67, 72],
      },
      {
        bassLow: 31, // G1
        bassHigh: 43, // G2
        bassFifth: 38, // D2
        arp: [55, 59, 62, 67, 71, 67, 62, 59], // G3 B3 D4 G4 B4
        stab: [55, 59, 62, 67],
      },
    ],
    // Playful call-and-response counter-melody
    lead: [
      // Bar 0 (Am)
      76, null, null, 79, null, 81, 79, null, 76, null, 72, null, 74, 76, null, null,
      // Bar 1 (F)
      77, null, null, 76, null, 72, 69, null, 72, null, 76, null, 77, 79, null, null,
      // Bar 2 (C)
      79, null, 84, null, 83, null, 79, 76, null, 72, 76, 79, 84, null, 83, 79,
      // Bar 3 (G)
      83, null, 79, null, 74, 79, 83, null, 86, null, 83, 79, 76, 74, 72, 71,
    ],
  },

  // Section 1 — Highway Hyper-Arp (F -> G -> Em -> Am)
  {
    name: 'Open-Road Highway Classic',
    vibe: 'highway_classic',
    chords: [
      {
        bassLow: 29, // F1
        bassHigh: 41, // F2
        bassFifth: 36, // C2
        arp: [53, 57, 60, 64, 65, 69, 72, 76], // Fmaj7 cascading shimmer
        stab: [53, 57, 60, 64],
      },
      {
        bassLow: 31, // G1
        bassHigh: 43, // G2
        bassFifth: 38, // D2
        arp: [55, 59, 62, 67, 71, 74, 71, 67], // G major bright climb
        stab: [55, 59, 62, 67],
      },
      {
        bassLow: 28, // E1
        bassHigh: 40, // E2
        bassFifth: 35, // B1
        arp: [52, 55, 59, 64, 67, 71, 76, 71], // Em soaring cascade
        stab: [52, 55, 59, 64],
      },
      {
        bassLow: 33, // A1
        bassHigh: 45, // A2
        bassFifth: 40, // E2
        arp: [57, 60, 64, 69, 72, 76, 79, 76], // Am7 electric lift
        stab: [57, 60, 64, 69],
      },
    ],
    // Soaring joyful arcade highway lead hook
    lead: [
      // Bar 0 (F)
      81, null, 79, 77, null, 76, 77, 81, null, 84, null, 81, 79, null, 77, 76,
      // Bar 1 (G)
      79, null, 83, 86, null, 83, 79, null, 83, null, 86, null, 88, 86, 83, 79,
      // Bar 2 (Em)
      83, null, 86, 88, null, 86, 83, 79, null, 76, 79, 83, 86, null, 83, 79,
      // Bar 3 (Am)
      81, null, 84, 88, null, 84, 81, null, 76, 79, 81, 84, 88, null, 84, 81,
    ],
  },

  // Section 2 — Fiesta / Heist Funk Drop (Dm -> Bb -> C -> A7)
  {
    name: 'K-Pop Candy Dance Break',
    vibe: 'kpop',
    chords: [
      {
        bassLow: 38, // D2
        bassHigh: 50, // D3
        bassFifth: 45, // A2
        arp: [62, 65, 69, 72, 74, 72, 69, 65], // Dm7
        stab: [62, 65, 69, 72],
      },
      {
        bassLow: 34, // Bb1
        bassHigh: 46, // Bb2
        bassFifth: 41, // F2
        arp: [58, 62, 65, 69, 70, 69, 65, 62], // Bbmaj7
        stab: [58, 62, 65, 69],
      },
      {
        bassLow: 36, // C2
        bassHigh: 48, // C3
        bassFifth: 43, // G2
        arp: [60, 64, 67, 72, 76, 72, 67, 64], // C
        stab: [60, 64, 67, 72],
      },
      {
        bassLow: 33, // A1
        bassHigh: 45, // A2
        bassFifth: 40, // E2
        arp: [57, 61, 64, 67, 69, 73, 76, 73], // A7 spicy funk turnaround
        stab: [57, 61, 64, 67],
      },
    ],
    // Brassy syncopated detuned funk lead stabs
    lead: [
      // Bar 0 (Dm)
      74, null, null, 77, null, null, 81, null, 79, 77, null, 74, null, 72, 74, null,
      // Bar 1 (Bb)
      77, null, null, 82, null, null, 81, null, 77, null, 74, 77, null, 79, 77, null,
      // Bar 2 (C)
      79, null, 84, null, null, 84, 83, null, 79, null, 76, 79, 84, null, 86, null,
      // Bar 3 (A7)
      81, null, 79, 76, null, 73, 76, null, 79, null, 81, null, 85, null, 81, 79,
    ],
  },

  // Section 3 — Overdrive Chorus Anthem (Am -> C -> G -> F, +2 heroic key-lift in overdrive / bonus!)
  {
    name: 'Route 66 Overdrive Classic',
    vibe: 'highway_classic',
    chords: [
      {
        bassLow: 33, // A1
        bassHigh: 45, // A2
        bassFifth: 40, // E2
        arp: [57, 64, 69, 72, 76, 72, 69, 64],
        stab: [57, 60, 64, 69],
      },
      {
        bassLow: 36, // C2
        bassHigh: 48, // C3
        bassFifth: 43, // G2
        arp: [60, 67, 72, 76, 79, 76, 72, 67],
        stab: [60, 64, 67, 72],
      },
      {
        bassLow: 31, // G1
        bassHigh: 43, // G2
        bassFifth: 38, // D2
        arp: [55, 62, 67, 71, 74, 71, 67, 62],
        stab: [55, 59, 62, 67],
      },
      {
        bassLow: 29, // F1
        bassHigh: 41, // F2
        bassFifth: 36, // C2
        arp: [53, 60, 65, 69, 72, 69, 65, 60],
        stab: [53, 57, 60, 65],
      },
    ],
    // Exhilarating twin-oscillator arcade hero anthem
    lead: [
      // Bar 0 (Am)
      81, null, 84, null, 88, null, 84, 81, null, 79, 81, 84, 88, null, 86, 84,
      // Bar 1 (C)
      84, null, 88, null, 91, null, 88, 84, null, 83, 84, 88, 91, null, 88, 84,
      // Bar 2 (G)
      86, null, 83, null, 79, null, 83, 86, null, 88, 86, 83, 86, null, 83, 79,
      // Bar 3 (F)
      81, null, 84, 86, 88, null, 84, 81, 79, null, 81, 84, 88, null, 91, 88,
    ],
  },
  // Section 4 — K-Pop Starlight Chorus (Fmaj7 -> G6 -> Em7 -> Am7)
  {
    name: 'K-Pop Starlight Chorus',
    vibe: 'kpop',
    chords: [
      { bassLow: 29, bassHigh: 41, bassFifth: 36, arp: [65, 69, 72, 76, 81, 76, 72, 69], stab: [65, 69, 72, 76] },
      { bassLow: 31, bassHigh: 43, bassFifth: 38, arp: [67, 71, 74, 76, 79, 76, 74, 71], stab: [67, 71, 74, 76] },
      { bassLow: 28, bassHigh: 40, bassFifth: 35, arp: [64, 67, 71, 74, 79, 74, 71, 67], stab: [64, 67, 71, 74] },
      { bassLow: 33, bassHigh: 45, bassFifth: 40, arp: [69, 72, 76, 79, 84, 79, 76, 72], stab: [69, 72, 76, 79] },
    ],
    lead: [
      // Bouncy K-Pop chorus hook with catchy syncopation
      81, null, 81, 84, null, 88, null, 84, 81, null, 79, 81, null, 84, 81, null,
      83, null, 83, 86, null, 88, null, 86, 83, null, 79, 83, null, 86, 83, null,
      79, null, 83, 86, null, 88, 91, null, 88, null, 86, 83, null, 79, 76, null,
      81, 84, null, 88, null, 91, 88, null, 84, null, 81, 84, 88, null, 93, 91,
    ],
  },
  // Section 5 — Classic Highway Road-Trip Rock (E5 -> D5 -> A5 -> B5)
  {
    name: 'Classic Highway Rock Riff',
    vibe: 'highway_classic',
    chords: [
      { bassLow: 28, bassHigh: 40, bassFifth: 35, arp: [52, 59, 64, 67, 71, 67, 64, 59], stab: [52, 59, 64, 68] },
      { bassLow: 26, bassHigh: 38, bassFifth: 33, arp: [50, 57, 62, 66, 69, 66, 62, 57], stab: [50, 57, 62, 66] },
      { bassLow: 33, bassHigh: 45, bassFifth: 40, arp: [57, 61, 64, 69, 73, 69, 64, 61], stab: [57, 61, 64, 69] },
      { bassLow: 35, bassHigh: 47, bassFifth: 42, arp: [59, 63, 66, 71, 75, 71, 66, 63], stab: [59, 63, 66, 71] },
    ],
    lead: [
      // Anthemic classic highway guitar riff
      76, null, 76, null, 79, 80, 76, null, 71, null, 74, 76, null, 79, 76, null,
      74, null, 74, null, 78, null, 74, null, 69, null, 71, 74, null, 78, 74, null,
      81, null, 81, 80, 76, null, 73, null, 76, null, 80, 81, null, 83, 81, null,
      83, null, 83, null, 86, 87, 83, null, 79, 80, 83, null, 88, null, 86, 83,
    ],
  },
];

// A minor / C major pentatonic intervals for escalating trick combos
const PENTATONIC_SCALE = [0, 3, 5, 7, 10]; // A, C, D, E, G

// Joyful major pentatonic ladder up to +12 semitones for coin streaks (1..12)
const COIN_STREAK_LADDER = [0, 2, 4, 7, 9, 12];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private musicFxSend: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicEnabled = true;
  private sfxEnabled = true;
  private musicWanted = false;
  private isPlayingMusic = false;

  private intensity: AudioIntensityMode = 'map';
  private targetTempoFactor = 1.0;
  private currentTempoFactor = 1.0;
  private customTempoOverride = false;

  // Dynamic race momentum state (driven smoothly via setRaceMomentum)
  private raceProgress = 0;
  private raceSpeedRatio = 0;
  private raceComboCount = 0;
  private inBonusRoute = false;
  private lastFilterTargetFreq = 0;

  private schedulerTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private leadBoostUntil = 0;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master dynamics compressor glues drums, bass, pads & SFX with punchy warmth
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(14, ctx.currentTime);
      compressor.ratio.setValueAtTime(5.5, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.13, ctx.currentTime);
      compressor.connect(ctx.destination);
      this.compressor = compressor;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.86, ctx.currentTime);
      masterGain.connect(compressor);
      this.masterGain = masterGain;

      // Music bus with warm low-shelf bass punch, silky high-shelf air & dynamic dream filter
      const musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      const initFreq = this.getTargetFilterFreq();
      this.lastFilterTargetFreq = initFreq;
      musicFilter.frequency.setValueAtTime(initFreq, ctx.currentTime);
      musicFilter.Q.setValueAtTime(this.getTargetFilterQ(), ctx.currentTime);
      this.musicFilter = musicFilter;

      const warmBassEq = ctx.createBiquadFilter();
      warmBassEq.type = 'lowshelf';
      warmBassEq.frequency.setValueAtTime(98, ctx.currentTime);
      warmBassEq.gain.setValueAtTime(3.6, ctx.currentTime);

      const silkyAirEq = ctx.createBiquadFilter();
      silkyAirEq.type = 'highshelf';
      silkyAirEq.frequency.setValueAtTime(6400, ctx.currentTime);
      silkyAirEq.gain.setValueAtTime(2.2, ctx.currentTime);

      const musicGain = ctx.createGain();
      musicGain.gain.setValueAtTime(this.musicEnabled ? 0.44 : 0.0001, ctx.currentTime);
      musicFilter.connect(warmBassEq);
      warmBassEq.connect(silkyAirEq);
      silkyAirEq.connect(musicGain);
      musicGain.connect(masterGain);
      this.musicGain = musicGain;

      // Lush Stereo Ping-Pong Tape Echo Send (gives leads, pads & arps wide studio polish!)
      const fxSend = ctx.createGain();
      fxSend.gain.setValueAtTime(0.32, ctx.currentTime);
      this.musicFxSend = fxSend;

      const delayL = ctx.createDelay(1.0);
      delayL.delayTime.setValueAtTime(0.238, ctx.currentTime);
      const delayR = ctx.createDelay(1.0);
      delayR.delayTime.setValueAtTime(0.357, ctx.currentTime);

      const fbFilter = ctx.createBiquadFilter();
      fbFilter.type = 'lowpass';
      fbFilter.frequency.setValueAtTime(2200, ctx.currentTime);

      const fbGain = ctx.createGain();
      fbGain.gain.setValueAtTime(0.28, ctx.currentTime);

      fxSend.connect(delayL);
      delayL.connect(delayR);
      delayR.connect(fbFilter);
      fbFilter.connect(fbGain);
      fbGain.connect(delayL);

      if (typeof ctx.createStereoPanner === 'function') {
        const panL = ctx.createStereoPanner();
        panL.pan.setValueAtTime(-0.62, ctx.currentTime);
        const panR = ctx.createStereoPanner();
        panR.pan.setValueAtTime(0.62, ctx.currentTime);
        delayL.connect(panL);
        delayR.connect(panR);
        panL.connect(musicFilter);
        panR.connect(musicFilter);
      } else {
        delayL.connect(musicFilter);
        delayR.connect(musicFilter);
      }

      // SFX bus
      const sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(this.sfxEnabled ? 0.72 : 0.0001, ctx.currentTime);
      sfxGain.connect(masterGain);
      this.sfxGain = sfxGain;

      // Shared white-noise buffer (1.5s) for drums, whooshes, crashes, and fireworks
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      return ctx;
    } catch {
      return null;
    }
  }

  private getReadySfxBus(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.sfxEnabled) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx.state !== 'running') return null;
    return { ctx, out: this.sfxGain };
  }

  private getTargetFilterFreq(): number {
    switch (this.intensity) {
      case 'map':
        return 1950;
      case 'race': {
        const excitementBoost =
          this.raceProgress * 2200 + (this.inBonusRoute ? 2400 : 0);
        return clamp(13600 + excitementBoost, 13600, 18500);
      }
      case 'snatch':
        return 18500;
      case 'slowmo':
        return 680;
      case 'win':
        return 1250;
    }
  }

  private getTargetFilterQ(): number {
    switch (this.intensity) {
      case 'slowmo':
        return 2.4;
      case 'win':
        return 1.6;
      case 'map':
        return 0.9;
      default:
        return this.inBonusRoute ? 0.85 : 0.7;
    }
  }

  private computeDynamicRaceTempoFactor(mode: AudioIntensityMode): number {
    // Base race BPM = 126 -> accelerates smoothly up to ~162 BPM (~1.29x)
    const progressBoost = this.raceProgress * 0.14;
    const speedBoost = clamp(this.raceSpeedRatio, 0, 1.4) * 0.06;
    const bonusBoost = this.inBonusRoute ? 0.055 : 0;
    const comboBoost = Math.min(this.raceComboCount, 10) * 0.0025;
    const snatchBoost = mode === 'snatch' ? 0.045 : 0;
    return clamp(
      1.0 + progressBoost + speedBoost + bonusBoost + comboBoost + snatchBoost,
      1.0,
      1.295,
    );
  }

  private getDefaultTempoForIntensity(mode: AudioIntensityMode): number {
    switch (mode) {
      case 'map':
        return 0.94;
      case 'race':
        return this.computeDynamicRaceTempoFactor('race');
      case 'snatch':
        return this.computeDynamicRaceTempoFactor('snatch');
      case 'slowmo':
        return 0.45;
      case 'win':
        return 0.48;
    }
  }

  private applyFilterEnvelope(transitionSec = 0.28): void {
    if (!this.ctx || !this.musicFilter) return;
    try {
      const now = this.ctx.currentTime;
      let targetFreq = this.getTargetFilterFreq();
      let targetQ = this.getTargetFilterQ();

      // If caller manually slowed tempo via setTempoFactor, smoothly engage dream filter
      if (this.customTempoOverride && this.targetTempoFactor <= 0.6) {
        targetFreq = Math.min(targetFreq, 720);
        targetQ = Math.max(targetQ, 2.2);
      }

      this.lastFilterTargetFreq = targetFreq;
      this.musicFilter.frequency.cancelScheduledValues(now);
      this.musicFilter.frequency.setTargetAtTime(targetFreq, now, transitionSec * 0.35);
      this.musicFilter.Q.cancelScheduledValues(now);
      this.musicFilter.Q.setTargetAtTime(targetQ, now, transitionSec * 0.35);
    } catch {
      // Ignore scheduling errors on closed/interrupted contexts
    }
  }

  /**
   * Safely unlocks/resumes the Web Audio context on first user gesture.
   */
  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended') {
        ctx
          .resume()
          .then(() => {
            if (this.musicWanted && this.musicEnabled && !this.isPlayingMusic) {
              this.beginScheduler();
            }
          })
          .catch(() => {});
      } else if (ctx.state === 'running' && this.musicWanted && this.musicEnabled && !this.isPlayingMusic) {
        this.beginScheduler();
      }
    } catch {
      // Ignore browser autoplay restrictions
    }
  }

  public setMusicEnabled(v: boolean): void {
    this.musicEnabled = v;
    if (this.ctx && this.musicGain) {
      try {
        const now = this.ctx.currentTime;
        this.musicGain.gain.cancelScheduledValues(now);
        this.musicGain.gain.setTargetAtTime(v ? 0.4 : 0.0001, now, 0.04);
      } catch {
        // Ignore
      }
    }
    if (!v) {
      this.haltScheduler();
    } else if (this.musicWanted) {
      this.startMusic();
    }
  }

  public setSfxEnabled(v: boolean): void {
    this.sfxEnabled = v;
    if (this.ctx && this.sfxGain) {
      try {
        const now = this.ctx.currentTime;
        this.sfxGain.gain.cancelScheduledValues(now);
        this.sfxGain.gain.setTargetAtTime(v ? 0.72 : 0.0001, now, 0.03);
      } catch {
        // Ignore
      }
    }
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public isSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  /**
   * Smoothly drives live arcade BPM (~126 -> ~162 BPM) and musical excitement
   * as the race progresses, while preserving dreamy slow-mo / win glides.
   */
  public setRaceMomentum(
    progress: number,
    speedRatio: number,
    comboCount: number,
    inBonusRoute: boolean,
  ): void {
    const prevBonus = this.inBonusRoute;
    this.raceProgress = clamp(Number.isFinite(progress) ? progress : 0, 0, 1);
    this.raceSpeedRatio = clamp(Number.isFinite(speedRatio) ? speedRatio : 0, 0, 1.4);
    this.raceComboCount = Math.max(0, Number.isFinite(comboCount) ? Math.floor(comboCount) : 0);
    this.inBonusRoute = Boolean(inBonusRoute);

    if (this.intensity === 'race' || this.intensity === 'snatch') {
      this.customTempoOverride = false;
      this.targetTempoFactor = this.computeDynamicRaceTempoFactor(this.intensity);

      const desiredFreq = this.getTargetFilterFreq();
      if (prevBonus !== this.inBonusRoute || Math.abs(desiredFreq - this.lastFilterTargetFreq) > 400) {
        this.applyFilterEnvelope(0.35);
      }
    }
  }

  public setTempoFactor(factor: number): void {
    const clamped = clamp(Number.isFinite(factor) ? factor : 1.0, 0.25, 2.0);
    this.targetTempoFactor = clamped;
    this.customTempoOverride = true;
    this.applyFilterEnvelope(0.25);
  }

  public getTempoFactor(): number {
    return this.targetTempoFactor;
  }

  public setIntensity(mode: AudioIntensityMode): void {
    const prev = this.intensity;
    this.intensity = mode;
    this.customTempoOverride = false;

    if (mode === 'map') {
      this.raceProgress = 0;
      this.raceSpeedRatio = 0;
      this.raceComboCount = 0;
      this.inBonusRoute = false;
    } else if (mode === 'race' && (prev === 'map' || prev === 'win')) {
      // Kick off a fresh race right on Section 0 (Neon Ignition Groove) beat 0!
      this.currentStep = 0;
    }

    this.targetTempoFactor = this.getDefaultTempoForIntensity(mode);
    this.applyFilterEnvelope(mode === 'slowmo' || mode === 'win' ? 0.22 : 0.3);
  }

  public getIntensity(): AudioIntensityMode {
    return this.intensity;
  }

  public startMusic(): void {
    this.musicWanted = true;
    if (!this.musicEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        ctx
          .resume()
          .then(() => {
            if (this.musicWanted && this.musicEnabled && !this.isPlayingMusic) {
              this.beginScheduler();
            }
          })
          .catch(() => {});
        return;
      }
      if (ctx.state === 'running' && !this.isPlayingMusic) {
        this.beginScheduler();
      }
    } catch {
      // Ignore
    }
  }

  public stopMusic(): void {
    this.musicWanted = false;
    this.haltScheduler();
  }

  private beginScheduler(): void {
    if (!this.ctx || this.isPlayingMusic) return;
    this.isPlayingMusic = true;
    this.nextStepTime = this.ctx.currentTime + 0.05;
    if (this.musicGain) {
      try {
        this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.4 : 0.0001, this.ctx.currentTime, 0.05);
      } catch {
        // Ignore
      }
    }
    this.applyFilterEnvelope(0.15);

    this.schedulerTimer = setInterval(() => {
      this.schedulerTick();
    }, LOOKAHEAD_MS);
  }

  private haltScheduler(): void {
    this.isPlayingMusic = false;
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.isPlayingMusic || !this.musicEnabled) return;
    if (this.ctx.state !== 'running') return;

    try {
      const now = this.ctx.currentTime;
      // Recover cleanly if tab was backgrounded and clock jumped far ahead
      if (this.nextStepTime < now - 0.25) {
        this.nextStepTime = now + 0.04;
      }

      while (this.nextStepTime < now + SCHEDULE_AHEAD_SEC) {
        // Smooth tempo glide + subtle 16th-note groove swing for head-nodding bounce!
        this.currentTempoFactor += (this.targetTempoFactor - this.currentTempoFactor) * 0.18;
        const effectiveBpm = BASE_BPM * clamp(this.currentTempoFactor, 0.25, 2.0);
        const stepDuration = 60 / effectiveBpm / 4; // 16th note duration in seconds
        const swingOffset = this.currentStep % 2 === 1 ? stepDuration * 0.075 : 0;

        this.scheduleStep(this.currentStep, this.nextStepTime + swingOffset, stepDuration);

        this.nextStepTime += stepDuration;
        this.currentStep = (this.currentStep + 1) % TOTAL_STEPS;
      }
    } catch {
      // Never crash game loop on audio errors
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number): void {
    if (!this.ctx || !this.musicFilter) return;

    const sectionIndex = Math.floor(step / STEPS_PER_SECTION) % NUM_SECTIONS;
    const stepInPhrase = step % STEPS_PER_SECTION;
    const barIndex = Math.floor(stepInPhrase / 16) % 4;
    const stepInBar = stepInPhrase % 16;
    const section = MUSICAL_SECTIONS[sectionIndex];
    const chord = section.chords[barIndex];
    const mode = this.intensity;
    const isHighEnergy = mode === 'race' || mode === 'snatch';
    const isFillZone = isHighEnergy && stepInPhrase >= 60;

    // Heroic +2 semitone key-lift on peak anthem sections when progress >= 0.72 or on a Bonus Sidetrack!
    const heroicLift = (sectionIndex === 3 || sectionIndex === 4) && (this.raceProgress >= 0.72 || this.inBonusRoute);
    const transpose = heroicLift ? 2 : 0;

    // 1. Section-tailored Bassline (octave-slap, hyper-drive, syncopated funk, or overdrive + sub-bass)
    this.scheduleBassNote(time, stepDur, stepInBar, chord, mode, sectionIndex, transpose, isFillZone);

    // 2. Sparkling Arpeggio & Lush Octave Shimmer
    this.scheduleArpNote(time, stepDur, stepInBar, chord, mode, sectionIndex, transpose);

    // 3. Section-specific Disco/Funk Chord Stabs & Chorus Octave Shimmer Pad
    if (mode !== 'map') {
      this.scheduleChordAccent(time, stepDur, barIndex, stepInBar, chord, mode, sectionIndex, transpose);
    }

    // 4. Drums, Funk Cowbell/Woodblock Percussion, & 4-Bar Transition Fills + Synth Risers
    this.scheduleDrums(time, stepDur, stepInPhrase, stepInBar, mode, sectionIndex, isFillZone);

    // 4b. Genre Mashup Signature Layer: K-Pop Sparkle Pluck/Clap vs. Highway Classic Power-Chord Riff!
    if (mode !== 'map') {
      if (section.vibe === 'kpop') {
        if (stepInBar === 4 || stepInBar === 12) {
          this.scheduleKpopClap(time, isHighEnergy ? 0.22 : 0.14);
        }
        if (stepInBar === 3 || stepInBar === 11 || (isHighEnergy && stepInBar === 14)) {
          const pluckMidi = chord.stab[stepInBar % chord.stab.length] + 12 + transpose;
          this.scheduleKpopPluck(time, pluckMidi, stepDur * 1.4, isHighEnergy ? 0.15 : 0.09);
        }
      } else {
        if (stepInBar === 0 || stepInBar === 6 || stepInBar === 12) {
          this.scheduleHighwayPowerChord(time, chord.bassHigh + transpose, stepDur * 2.1, isHighEnergy ? 0.14 : 0.08);
        }
      }
    }

    // 5. Catchy Rotating Melodies (K-Pop synth hooks & classic highway guitar/arcade anthems)
    const leadMidi = section.lead[stepInPhrase];
    const comboExcited = time < this.leadBoostUntil || this.raceComboCount >= 3 || this.inBonusRoute;
    if (leadMidi !== null && mode !== 'map') {
      this.scheduleLeadNote(
        time,
        stepDur,
        leadMidi + transpose,
        mode,
        sectionIndex,
        comboExcited || heroicLift,
      );
    }
  }

  private scheduleKpopClap(time: number, vol: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, time);
    bp.Q.setValueAtTime(1.8, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.musicFilter);
    if (this.musicFxSend) g.connect(this.musicFxSend);
    src.start(time);
    src.stop(time + 0.12);
  }

  private scheduleKpopPluck(time: number, midi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToFreq(midi), time);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(4800, time);
    filt.frequency.exponentialRampToValueAtTime(1200, time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filt);
    filt.connect(g);
    g.connect(this.musicFilter);
    if (this.musicFxSend) g.connect(this.musicFxSend);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private scheduleHighwayPowerChord(time: number, rootMidi: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const notes = [rootMidi, rootMidi + 7, rootMidi + 12];
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1150, time);
    filt.Q.setValueAtTime(0.95, time);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    filt.connect(g);
    g.connect(this.musicFilter);
    for (const m of notes) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(m), time);
      osc.connect(filt);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  private scheduleBassNote(
    time: number,
    stepDur: number,
    stepInBar: number,
    chord: SectionChordBar,
    mode: AudioIntensityMode,
    sectionIndex: number,
    transpose: number,
    isFillZone: boolean,
  ): void {
    if (!this.ctx || !this.musicFilter) return;

    // Spacious 8ths on 'map' or 'slowmo'
    if ((mode === 'map' || mode === 'slowmo') && stepInBar % 2 === 1) {
      return;
    }

    let midi = chord.bassLow;
    let isSlap = false;
    let noteLen = mode === 'map' || mode === 'slowmo' ? stepDur * 1.75 : stepDur * 0.9;

    if (sectionIndex === 0) {
      // Section 0: Funky octave-slap synthwave bassline
      if (stepInBar === 1 || stepInBar === 4 || stepInBar === 7 || stepInBar === 9 || stepInBar === 13) {
        return;
      }
      if (stepInBar === 2 || stepInBar === 6 || stepInBar === 11 || stepInBar === 14) {
        midi = chord.bassHigh;
        isSlap = true;
      } else if (stepInBar === 10 || stepInBar === 15) {
        midi = chord.bassFifth;
      } else {
        midi = chord.bassLow;
      }
      noteLen = isSlap ? stepDur * 0.78 : stepDur * 1.15;
    } else if (sectionIndex === 1) {
      // Section 1: Relentless 16th-note Highway Outrun octave drive
      const useOctave = stepInBar % 2 === 1;
      midi = useOctave ? chord.bassHigh : chord.bassLow;
    } else if (sectionIndex === 2) {
      // Section 2: Syncopated bouncy Fiesta/Heist funk bass groove
      const funkHits = [0, 3, 6, 8, 10, 11, 14, 15];
      if (mode !== 'map' && mode !== 'slowmo' && !funkHits.includes(stepInBar)) {
        return;
      }
      if (stepInBar === 6 || stepInBar === 11 || stepInBar === 15) {
        midi = chord.bassHigh;
        isSlap = true;
      } else if (stepInBar === 10 || stepInBar === 14) {
        midi = chord.bassFifth;
      }
      noteLen = isSlap ? stepDur * 0.75 : stepDur * 1.2;
    } else {
      // Section 3: Overdrive Chorus driving bass + booming punchy sub-bass
      const useOctave = stepInBar % 4 === 2 || stepInBar === 15;
      midi = useOctave ? chord.bassHigh : chord.bassLow;
    }

    const freq = midiToFreq(midi + transpose);
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff =
      mode === 'map'
        ? 720
        : isSlap
          ? 2200
          : sectionIndex === 2
            ? 1750
            : mode === 'snatch' || sectionIndex === 3
              ? 1550
              : 1200;
    filter.frequency.setValueAtTime(peakCutoff, time);
    filter.frequency.exponentialRampToValueAtTime(165, time + noteLen);
    filter.Q.setValueAtTime(sectionIndex === 2 ? 3.8 : isSlap ? 3.2 : 2.4, time);

    // Subtle sidechain ducking on kick beats (0, 4, 8, 12)
    const isKickBeat = stepInBar % 4 === 0 && !isFillZone;
    const baseVol = mode === 'map' ? 0.18 : mode === 'slowmo' ? 0.21 : 0.24;
    const peakGain = isKickBeat ? baseVol * 0.65 : baseVol;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + noteLen);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicFilter);

    osc.start(time);
    osc.stop(time + noteLen + 0.02);

    // Dedicated warm booming 808 sub-bass sine layer across ALL sections for rich low end!
    if ((stepInBar % 4 === 0 || (sectionIndex === 3 && stepInBar % 2 === 0)) && mode !== 'map') {
      const subFreq = midiToFreq(chord.bassLow + transpose);
      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(subFreq, time);

      const subGain = this.ctx.createGain();
      const subDur = stepDur * (sectionIndex === 3 ? 1.65 : 2.8);
      const subVol = isKickBeat ? 0.14 : 0.21;
      subGain.gain.setValueAtTime(0.0001, time);
      subGain.gain.linearRampToValueAtTime(subVol, time + 0.018);
      subGain.gain.exponentialRampToValueAtTime(0.0001, time + subDur);

      sub.connect(subGain);
      subGain.connect(this.musicFilter);
      sub.start(time);
      sub.stop(time + subDur + 0.02);
    }
  }

  private scheduleArpNote(
    time: number,
    stepDur: number,
    stepInBar: number,
    chord: SectionChordBar,
    mode: AudioIntensityMode,
    sectionIndex: number,
    transpose: number,
  ): void {
    if (!this.ctx || !this.musicFilter) return;

    // Sparse shimmering 8ths on map; tighter funk pocket in section 2; sparkling 16ths in 0/1/3
    if (mode === 'map' && stepInBar % 2 === 1) return;
    if (sectionIndex === 2 && stepInBar % 2 === 1 && !this.inBonusRoute) return;

    const isHyperArp = sectionIndex === 1;
    const arpIdx = isHyperArp
      ? stepInBar % chord.arp.length
      : (stepInBar + (mode === 'snatch' ? 1 : 0)) % chord.arp.length;

    let octaveShift = 0;
    if (isHyperArp && stepInBar >= 8) {
      octaveShift = 12;
    } else if ((mode === 'snatch' || this.inBonusRoute || sectionIndex === 3) && stepInBar % 8 >= 4) {
      octaveShift = 12;
    }

    const freq = midiToFreq(chord.arp[arpIdx] + octaveShift + transpose);

    // Velvety warm analog pluck (smooth triangle + gentle detuned saw -> warm LP filter + stereo echo!)
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const oscWarm = this.ctx.createOscillator();
    oscWarm.type = 'sawtooth';
    oscWarm.frequency.setValueAtTime(freq, time);
    oscWarm.detune.setValueAtTime(isHyperArp ? 7 : 5, time);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const noteLen = mode === 'slowmo' || mode === 'win' ? stepDur * 1.9 : stepDur * (isHyperArp ? 1.05 : 0.92);
    lp.frequency.setValueAtTime(clamp(freq * (isHyperArp ? 3.2 : 2.6), 650, 5200), time);
    lp.frequency.exponentialRampToValueAtTime(clamp(freq * 1.15, 320, 1400), time + noteLen);
    lp.Q.setValueAtTime(1.2, time);

    const gain = this.ctx.createGain();
    const vol =
      mode === 'map'
        ? 0.055
        : isHyperArp
          ? 0.075
          : mode === 'slowmo'
            ? 0.08
            : sectionIndex === 2
              ? 0.055
              : 0.068;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + noteLen);

    osc.connect(lp);
    oscWarm.connect(lp);
    lp.connect(gain);
    gain.connect(this.musicFilter);
    if (this.musicFxSend) {
      gain.connect(this.musicFxSend);
    }

    osc.start(time);
    oscWarm.start(time);
    osc.stop(time + noteLen + 0.02);
    oscWarm.stop(time + noteLen + 0.02);
  }

  private scheduleChordAccent(
    time: number,
    stepDur: number,
    barIndex: number,
    stepInBar: number,
    chord: SectionChordBar,
    mode: AudioIntensityMode,
    sectionIndex: number,
    transpose: number,
  ): void {
    if (!this.ctx || !this.musicFilter) return;

    // ── LUSH SIDECHAINED SYNTHWAVE PAD (breathes warmly around the kick on every half-bar!) ──
    if (stepInBar === 0 || stepInBar === 8) {
      const padDur = stepDur * 7.6;
      const padFilter = this.ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(680, time);
      padFilter.frequency.linearRampToValueAtTime(mode === 'slowmo' ? 1150 : 2100, time + padDur * 0.45);
      padFilter.frequency.exponentialRampToValueAtTime(740, time + padDur);
      padFilter.Q.setValueAtTime(0.85, time);

      // Authentic sidechain pump: swells smoothly up right AFTER the kick transient!
      const padGain = this.ctx.createGain();
      const padVol = mode === 'slowmo' ? 0.032 : 0.044;
      padGain.gain.setValueAtTime(0.0001, time);
      padGain.gain.linearRampToValueAtTime(padVol, time + stepDur * 1.15);
      padGain.gain.setValueAtTime(padVol * 0.88, time + stepDur * 3.8);
      padGain.gain.linearRampToValueAtTime(padVol * 0.35, time + stepDur * 4.15);
      padGain.gain.linearRampToValueAtTime(padVol, time + stepDur * 5.2);
      padGain.gain.exponentialRampToValueAtTime(0.0001, time + padDur);

      padFilter.connect(padGain);
      padGain.connect(this.musicFilter);
      if (this.musicFxSend) {
        padGain.connect(this.musicFxSend);
      }

      const padNotes = [chord.stab[0], chord.stab[1], chord.stab[2], chord.stab[3]];
      for (let i = 0; i < padNotes.length; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(padNotes[i] + transpose), time);
        osc.detune.setValueAtTime((i - 1.5) * 6.5, time);
        osc.connect(padFilter);
        osc.start(time);
        osc.stop(time + padDur + 0.04);
      }
    }

    if (sectionIndex === 0) {
      // Bouncy offbeat disco-funk electric piano/synth stabs
      const isStab =
        stepInBar === 2 ||
        stepInBar === 6 ||
        stepInBar === 10 ||
        stepInBar === 14 ||
        ((barIndex === 1 || barIndex === 3) && stepInBar === 15);
      if (!isStab) return;

      const dur = stepDur * 1.1;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, time);
      filter.frequency.exponentialRampToValueAtTime(880, time + dur);
      filter.Q.setValueAtTime(1.3, time);

      const g = this.ctx.createGain();
      const vol = mode === 'slowmo' ? 0.038 : 0.052;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      filter.connect(g);
      g.connect(this.musicFilter);
      if (this.musicFxSend) g.connect(this.musicFxSend);

      for (let i = 0; i < chord.stab.length; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = i % 2 === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(chord.stab[i] + transpose), time);
        osc.detune.setValueAtTime(i % 2 === 0 ? -5 : 5, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.02);
      }
    } else if (sectionIndex === 2) {
      // Syncopated funk brass-chord chops on steps 3, 6, 11, 14
      const isFunkChop = stepInBar === 3 || stepInBar === 6 || stepInBar === 11 || stepInBar === 14;
      if (!isFunkChop) return;

      const dur = stepDur * 0.92;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1250, time);
      filter.frequency.exponentialRampToValueAtTime(3400, time + dur * 0.35);
      filter.frequency.exponentialRampToValueAtTime(1100, time + dur);
      filter.Q.setValueAtTime(1.6, time);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.052, time + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      filter.connect(g);
      g.connect(this.musicFilter);
      if (this.musicFxSend) g.connect(this.musicFxSend);

      for (let i = 0; i < 3; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(chord.stab[i] + transpose), time);
        osc.detune.setValueAtTime((i - 1) * 8, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.02);
      }
    } else if (sectionIndex === 3) {
      // Lush high-octave shimmer chords pulsing on beats 0 & 8 (plus airy sparkle on 4 & 12)
      if (stepInBar % 4 !== 0) return;

      const isDownbeat = stepInBar === 0 || stepInBar === 8;
      const dur = stepDur * (isDownbeat ? 3.5 : 2.1);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(620, time);

      const g = this.ctx.createGain();
      const vol = isDownbeat ? 0.046 : 0.032;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      filter.connect(g);
      g.connect(this.musicFilter);
      if (this.musicFxSend) g.connect(this.musicFxSend);

      const shimmerNotes = [chord.stab[0] + 12, chord.stab[2] + 12, chord.stab[3] + 12];
      shimmerNotes.forEach((midi, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = idx === 2 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi + transpose), time);
        osc.detune.setValueAtTime((idx - 1) * 7, time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.03);
      });
    }
  }

  private scheduleDrums(
    time: number,
    stepDur: number,
    stepInPhrase: number,
    stepInBar: number,
    mode: AudioIntensityMode,
    sectionIndex: number,
    isFillZone: boolean,
  ): void {
    if (!this.ctx || !this.musicFilter) return;

    // Bright arcade crash shimmer on section downbeat (step 0 of each 4-bar section)
    if (stepInPhrase === 0 && (mode === 'race' || mode === 'snatch')) {
      this.triggerCrashCymbal(time, 0.13, Math.min(0.65, stepDur * 5.2));
    }

    // 4-Bar Transition Drum Fills & Rising Synth Filter Sweep (steps 60..63)
    if (isFillZone) {
      if (stepInPhrase === 60) {
        this.triggerTransitionRiser(time, stepDur * 4.0);
      }
      this.triggerFillStep(time, stepDur, stepInPhrase - 60);
      return;
    }

    // Kick drum: four-on-the-floor + section-specific bounce pickup
    const kickHit =
      stepInBar % 4 === 0 ||
      ((mode === 'race' || mode === 'snatch') &&
        ((sectionIndex === 2 && (stepInBar === 10 || stepInBar === 14)) ||
          (sectionIndex !== 2 && stepInBar === 14)));
    if (kickHit) {
      const kickVol = mode === 'map' ? 0.32 : mode === 'slowmo' ? 0.38 : 0.56;
      this.triggerKick(time, kickVol);
    }

    // Snare & Crisp Clap on beats 2 & 4 (steps 4, 12)
    if (stepInBar === 4 || stepInBar === 12) {
      const snareVol = mode === 'map' ? 0.13 : mode === 'slowmo' ? 0.16 : 0.3;
      this.triggerSnare(time, snareVol, Math.min(0.21, stepDur * 1.35));
      if ((sectionIndex === 0 || sectionIndex === 3) && (mode === 'race' || mode === 'snatch')) {
        this.triggerClap(time, 0.17);
      }
    }

    // Section 2: Crisp Latin / Arcade Cowbell & Woodblock Percussion!
    if (sectionIndex === 2 && (mode === 'race' || mode === 'snatch')) {
      if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6 || stepInBar === 10 || stepInBar === 12 || stepInBar === 14) {
        this.triggerCowbell(time, stepInBar % 4 === 0 ? 0.095 : 0.075);
      }
      if (stepInBar === 2 || stepInBar === 5 || stepInBar === 8 || stepInBar === 11 || stepInBar === 15) {
        const highBlock = stepInBar === 2 || stepInBar === 11;
        this.triggerWoodblock(time, highBlock ? 1040 : 780, 0.1);
      }
    }

    // Hi-hats: section-aware groove + double-time 32nd flutter in Section 3 Overdrive!
    const hatHit =
      mode === 'race' || mode === 'snatch' || mode === 'win'
        ? true
        : stepInBar % 2 === 0;
    if (hatHit) {
      const isOpen =
        (sectionIndex === 0 || sectionIndex === 1)
          ? stepInBar % 4 === 2 && (mode === 'race' || mode === 'snatch')
          : stepInBar === 6 || stepInBar === 14;
      const accent = stepInBar % 2 === 0 ? 1.0 : 0.55;
      const hatVol = (mode === 'map' ? 0.045 : sectionIndex === 1 ? 0.095 : 0.085) * accent;
      this.triggerHat(time, hatVol, isOpen ? 0.115 : 0.032);

      // Energetic double-time hi-hats in Section 3 Overdrive Chorus Anthem (or Bonus Sidetrack!)
      if (
        (sectionIndex === 3 || this.inBonusRoute) &&
        (mode === 'race' || mode === 'snatch') &&
        stepInBar % 2 === 1
      ) {
        this.triggerHat(time + stepDur * 0.5, 0.052, 0.024);
      }
    }
  }

  private triggerFillStep(time: number, stepDur: number, fillIdx: number): void {
    // Rolling descending arcade tom + snare fill across steps 60, 61, 62, 63
    const tomPitches = [
      { start: 300, end: 155 }, // High tom
      { start: 245, end: 125 }, // Mid-high tom
      { start: 195, end: 98 },  // Mid-low tom
      { start: 155, end: 72 },  // Floor tom
    ];
    const spec = tomPitches[clamp(fillIdx, 0, 3)];
    this.triggerTom(time, spec.start, spec.end, 0.28);

    // Crisp snare/clap roll intensifying into beat 0
    if (fillIdx === 0 || fillIdx === 2) {
      this.triggerSnare(time, 0.24, Math.min(0.14, stepDur * 1.1));
    } else if (fillIdx === 1) {
      this.triggerSnare(time + stepDur * 0.5, 0.2, Math.min(0.1, stepDur * 0.85));
    } else {
      // Final step (63): double-time snare flam + punchy kick pickup!
      this.triggerSnare(time, 0.3, Math.min(0.15, stepDur * 1.1));
      this.triggerSnare(time + stepDur * 0.5, 0.33, Math.min(0.14, stepDur));
      this.triggerClap(time + stepDur * 0.5, 0.2);
      this.triggerKick(time, 0.44);
    }
  }

  private triggerTom(time: number, startFreq: number, endFreq: number, volume: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.13);

    const punch = this.ctx.createOscillator();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(startFreq * 0.65, time);
    punch.frequency.exponentialRampToValueAtTime(endFreq * 0.72, time + 0.14);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(gain);
    punch.connect(gain);
    gain.connect(this.musicFilter);

    osc.start(time);
    punch.start(time);
    osc.stop(time + 0.18);
    punch.stop(time + 0.18);
  }

  private triggerTransitionRiser(time: number, duration: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const dur = Math.max(0.2, duration);

    // 1. Rising bandpass noise air-sweep
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, time);
      bp.frequency.exponentialRampToValueAtTime(5600, time + dur);
      bp.Q.setValueAtTime(2.6, time);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, time);
      nGain.gain.linearRampToValueAtTime(0.15, time + dur * 0.88);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.02);

      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.musicFilter);

      noise.start(time, Math.random() * 0.4);
      noise.stop(time + dur + 0.04);
    }

    // 2. Rising neon synth filter sweep swell
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(880, time + dur);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, time);
    lp.frequency.exponentialRampToValueAtTime(6400, time + dur);
    lp.Q.setValueAtTime(3.2, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.095, time + dur * 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.03);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicFilter);

    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private triggerCrashCymbal(time: number, volume: number, duration: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicFilter);

    noise.start(time, Math.random() * 0.4);
    noise.stop(time + duration + 0.03);
  }

  private triggerKick(time: number, volume: number): void {
    if (!this.ctx || !this.musicFilter) return;
    // Deep punchy 808-House kick body
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.075);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume * 1.08, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + 0.24);

    // Subtle crisp beater click so the kick cuts through phone speakers!
    const click = this.ctx.createOscillator();
    click.type = 'triangle';
    click.frequency.setValueAtTime(620, time);
    click.frequency.exponentialRampToValueAtTime(140, time + 0.018);
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(volume * 0.24, time);
    cGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.022);
    click.connect(cGain);
    cGain.connect(this.musicFilter);
    click.start(time);
    click.stop(time + 0.028);
  }

  private triggerSnare(time: number, volume: number, duration: number): void {
    if (!this.ctx || !this.musicFilter) return;

    // Crispy noise burst
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2200, time);
      hp.Q.setValueAtTime(0.9, time);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(volume, time);
      nGain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.musicFilter);

      noise.start(time, Math.random() * 0.5);
      noise.stop(time + duration + 0.02);
    }

    // Punchy snare body
    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(215, time);
    body.frequency.exponentialRampToValueAtTime(115, time + 0.068);

    const bGain = this.ctx.createGain();
    bGain.gain.setValueAtTime(volume * 0.52, time);
    bGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);

    body.connect(bGain);
    bGain.connect(this.musicFilter);

    body.start(time);
    body.stop(time + 0.1);
  }

  private triggerClap(time: number, volume: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;

    // Triple micro-staggered arcade handclap snap
    const offsets = [0, 0.011, 0.022];
    for (let i = 0; i < offsets.length; i++) {
      const t0 = time + offsets[i];
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, t0);
      bp.Q.setValueAtTime(1.5, t0);

      const dur = i === 2 ? 0.11 : 0.024;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(volume * (i === 2 ? 1.0 : 0.65), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      noise.connect(bp);
      bp.connect(g);
      g.connect(this.musicFilter);

      noise.start(t0, Math.random() * 0.5);
      noise.stop(t0 + dur + 0.015);
    }
  }

  private triggerCowbell(time: number, volume: number): void {
    if (!this.ctx || !this.musicFilter) return;

    // Classic 808-style dual-square metallic arcade cowbell (545Hz + 815Hz)
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, time);
    bp.Q.setValueAtTime(2.6, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.095);

    bp.connect(g);
    g.connect(this.musicFilter);

    const freqs = [545, 815];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, time);
      osc.connect(bp);
      osc.start(time);
      osc.stop(time + 0.11);
    }
  }

  private triggerWoodblock(time: number, freq: number, volume: number): void {
    if (!this.ctx || !this.musicFilter) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.18, time);
    osc.frequency.exponentialRampToValueAtTime(freq, time + 0.016);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(volume, time + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    osc.connect(g);
    g.connect(this.musicFilter);

    osc.start(time);
    osc.stop(time + 0.065);
  }

  private triggerHat(time: number, volume: number, duration: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7800, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicFilter);

    noise.start(time, Math.random() * 0.6);
    noise.stop(time + duration + 0.015);
  }

  private scheduleLeadNote(
    time: number,
    stepDur: number,
    midi: number,
    mode: AudioIntensityMode,
    sectionIndex: number,
    excited: boolean,
  ): void {
    if (!this.ctx || !this.musicFilter) return;

    const freq = midiToFreq(midi);
    const isFunkBrass = sectionIndex === 2;
    const isOverdriveHero = sectionIndex === 3;
    const isCounterPluck = sectionIndex === 0;

    const dur =
      mode === 'win'
        ? stepDur * 2.2
        : isFunkBrass
          ? stepDur * 1.05
          : isCounterPluck
            ? stepDur * 1.2
            : stepDur * 1.55;

    const osc1 = this.ctx.createOscillator();
    osc1.type = isCounterPluck ? 'triangle' : 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc1.detune.setValueAtTime(isFunkBrass ? -10 : -8, time);

    const osc2 = this.ctx.createOscillator();
    osc2.type = isCounterPluck ? 'sine' : 'sawtooth';
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(isFunkBrass ? 10 : 8, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    if (isFunkBrass) {
      // Snappy warm brassy filter bite
      filter.frequency.setValueAtTime(880, time);
      filter.frequency.exponentialRampToValueAtTime(4200, time + 0.028);
      filter.frequency.exponentialRampToValueAtTime(1350, time + dur);
      filter.Q.setValueAtTime(2.0, time);
    } else {
      filter.frequency.setValueAtTime(isOverdriveHero || excited ? 5200 : 3900, time);
      filter.frequency.exponentialRampToValueAtTime(1250, time + dur);
      filter.Q.setValueAtTime(1.4, time);
    }

    const gain = this.ctx.createGain();
    const vol =
      mode === 'slowmo'
        ? 0.072
        : isOverdriveHero
          ? 0.105
          : isFunkBrass
            ? 0.095
            : isCounterPluck
              ? excited
                ? 0.092
                : 0.078
              : 0.096;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + (isFunkBrass ? 0.015 : 0.01));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicFilter);
    if (this.musicFxSend) {
      gain.connect(this.musicFxSend);
    }

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.03);
    osc2.stop(time + dur + 0.03);

    // Extra gleaming octave shimmer overtone in Overdrive Chorus or when excited/comboing!
    if ((isOverdriveHero || excited) && mode !== 'slowmo') {
      const shimmer = this.ctx.createOscillator();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(freq * 2, time);

      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.0001, time);
      sGain.gain.linearRampToValueAtTime(isOverdriveHero ? 0.042 : 0.03, time + 0.012);
      sGain.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.85);

      shimmer.connect(sGain);
      sGain.connect(this.musicFilter);
      shimmer.start(time);
      shimmer.stop(time + dur + 0.02);
    }
  }

  // =========================================================================
  // Rich Procedural Arcade SFX
  // =========================================================================

  public playJump(isBoard = false, isSuper = false): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      if (isBoard) {
        // Traffic-Sign Surfboard: punchy hover-thruster boost whoosh + neon metallic ring!
        const thruster = ctx.createOscillator();
        thruster.type = 'sawtooth';
        thruster.frequency.setValueAtTime(125, now);
        thruster.frequency.exponentialRampToValueAtTime(isSuper ? 440 : 340, now + 0.16);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, now);
        lp.frequency.exponentialRampToValueAtTime(3200, now + 0.14);
        lp.Q.setValueAtTime(2.2, now);

        const tGain = ctx.createGain();
        tGain.gain.setValueAtTime(0.0001, now);
        tGain.gain.linearRampToValueAtTime(0.24, now + 0.012);
        tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

        thruster.connect(lp);
        lp.connect(tGain);
        tGain.connect(out);
        thruster.start(now);
        thruster.stop(now + 0.23);

        // Hover-thruster air whoosh
        if (this.noiseBuffer) {
          const whoosh = ctx.createBufferSource();
          whoosh.buffer = this.noiseBuffer;

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(420, now);
          bp.frequency.exponentialRampToValueAtTime(isSuper ? 3600 : 2600, now + 0.17);
          bp.Q.setValueAtTime(1.5, now);

          const wGain = ctx.createGain();
          wGain.gain.setValueAtTime(0.0001, now);
          wGain.gain.linearRampToValueAtTime(0.2, now + 0.018);
          wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

          whoosh.connect(bp);
          bp.connect(wGain);
          wGain.connect(out);
          whoosh.start(now, Math.random() * 0.4);
          whoosh.stop(now + 0.22);
        }

        // Neon metallic highway-sign ring
        const ring = ctx.createOscillator();
        ring.type = 'triangle';
        ring.frequency.setValueAtTime(1180, now);
        ring.frequency.exponentialRampToValueAtTime(1760, now + 0.09);

        const overtone = ctx.createOscillator();
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(2360, now);
        overtone.frequency.exponentialRampToValueAtTime(3520, now + 0.12);

        const rGain = ctx.createGain();
        rGain.gain.setValueAtTime(0.0001, now);
        rGain.gain.linearRampToValueAtTime(0.14, now + 0.006);
        rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

        ring.connect(rGain);
        overtone.connect(rGain);
        rGain.connect(out);
        ring.start(now);
        overtone.start(now);
        ring.stop(now + 0.24);
        overtone.stop(now + 0.24);
      } else {
        // On foot: snappy bouncy arcade upward pitch-chirp + airy sneaker pop!
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(215, now);
        osc.frequency.exponentialRampToValueAtTime(isSuper ? 780 : 660, now + 0.14);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.3, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

        osc.connect(gain);
        gain.connect(out);
        osc.start(now);
        osc.stop(now + 0.19);

        // Crisp upper sparkle overtone
        const pop = ctx.createOscillator();
        pop.type = 'sine';
        pop.frequency.setValueAtTime(440, now);
        pop.frequency.exponentialRampToValueAtTime(isSuper ? 1240 : 1060, now + 0.11);

        const pGain = ctx.createGain();
        pGain.gain.setValueAtTime(0.14, now);
        pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

        pop.connect(pGain);
        pGain.connect(out);
        pop.start(now);
        pop.stop(now + 0.15);

        // Subtle sneaker push-off pop (airy burst + soft low tap)
        const tap = ctx.createOscillator();
        tap.type = 'sine';
        tap.frequency.setValueAtTime(145, now);
        tap.frequency.exponentialRampToValueAtTime(72, now + 0.045);

        const tapGain = ctx.createGain();
        tapGain.gain.setValueAtTime(0.18, now);
        tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

        tap.connect(tapGain);
        tapGain.connect(out);
        tap.start(now);
        tap.stop(now + 0.065);

        if (this.noiseBuffer) {
          const air = ctx.createBufferSource();
          air.buffer = this.noiseBuffer;

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1850, now);
          bp.frequency.exponentialRampToValueAtTime(3600, now + 0.055);
          bp.Q.setValueAtTime(1.6, now);

          const aGain = ctx.createGain();
          aGain.gain.setValueAtTime(0.0001, now);
          aGain.gain.linearRampToValueAtTime(0.14, now + 0.006);
          aGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

          air.connect(bp);
          bp.connect(aGain);
          aGain.connect(out);
          air.start(now, Math.random() * 0.5);
          air.stop(now + 0.08);
        }
      }

      // Super jump (crouch-charged or ramp launch): extra sparkling harmonic tail!
      if (isSuper) {
        const superSparkles = [76, 83, 88, 95]; // E5 -> B5 -> E6 -> B6
        superSparkles.forEach((midi, idx) => {
          const t0 = now + 0.04 + idx * 0.032;
          const freq = midiToFreq(midi);

          const osc = ctx.createOscillator();
          osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, t0);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.13, t0 + 0.006);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

          osc.connect(g);
          g.connect(out);
          osc.start(t0);
          osc.stop(t0 + 0.26);
        });
      }
    } catch {
      // Ignore
    }
  }

  public playMegaRamp(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Epic rising sub-whoosh
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(62, now);
      sub.frequency.exponentialRampToValueAtTime(240, now + 0.42);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.45, now + 0.06);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      sub.connect(subGain);
      subGain.connect(out);
      sub.start(now);
      sub.stop(now + 0.52);

      if (this.noiseBuffer) {
        const whoosh = ctx.createBufferSource();
        whoosh.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(320, now);
        bp.frequency.exponentialRampToValueAtTime(3400, now + 0.45);
        bp.Q.setValueAtTime(1.5, now);

        const wGain = ctx.createGain();
        wGain.gain.setValueAtTime(0.0001, now);
        wGain.gain.linearRampToValueAtTime(0.24, now + 0.12);
        wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

        whoosh.connect(bp);
        bp.connect(wGain);
        wGain.connect(out);
        whoosh.start(now);
        whoosh.stop(now + 0.58);
      }

      // 2. Shimmering neon Am9 launch chord
      const chordNotes = [57, 64, 67, 71, 76]; // A3, E4, G4, B4, E5
      chordNotes.forEach((midi, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        const freq = midiToFreq(midi);
        osc.frequency.setValueAtTime(freq * 0.96, now + idx * 0.025);
        osc.frequency.exponentialRampToValueAtTime(freq, now + idx * 0.025 + 0.14);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(5000, now);
        lp.frequency.exponentialRampToValueAtTime(1400, now + 0.72);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + idx * 0.025);
        g.gain.linearRampToValueAtTime(0.11, now + idx * 0.025 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.78);

        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(now + idx * 0.025);
        osc.stop(now + 0.82);
      });
    } catch {
      // Ignore
    }
  }

  public playTrick(comboLevel: number): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    // High combo streaks ignite the soundtrack's bright lead hook!
    if (comboLevel >= 3) {
      this.leadBoostUntil = now + 6.5;
    }

    try {
      const level = Math.max(0, Math.min(18, Math.floor(comboLevel) - 1));
      const octave = Math.floor(level / PENTATONIC_SCALE.length);
      const scaleIdx = level % PENTATONIC_SCALE.length;
      const rootMidi = 69 + octave * 12 + PENTATONIC_SCALE[scaleIdx]; // Starts at A4

      // 3-note ascending pentatonic synth sparkle
      const offsets = [0, 7, 12];
      offsets.forEach((semi, idx) => {
        const t0 = now + idx * 0.042;
        const freq = midiToFreq(Math.min(108, rootMidi + semi));

        const osc = ctx.createOscillator();
        osc.type = idx === 2 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, t0);

        const shimmer = ctx.createOscillator();
        shimmer.type = 'square';
        shimmer.frequency.setValueAtTime(freq * 1.005, t0);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(6400, t0);
        filter.frequency.exponentialRampToValueAtTime(1800, t0 + 0.22);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(idx === 2 ? 0.2 : 0.16, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);

        osc.connect(filter);
        shimmer.connect(filter);
        filter.connect(g);
        g.connect(out);

        osc.start(t0);
        shimmer.start(t0);
        osc.stop(t0 + 0.28);
        shimmer.stop(t0 + 0.28);
      });
    } catch {
      // Ignore
    }
  }

  public playTaunt(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // Funky arcade airhorn / vocal-synth double-stab ("BWA-BWAAA!")
      const hits = [
        { start: 0, dur: 0.11, pitchMul: 1.0 },
        { start: 0.135, dur: 0.28, pitchMul: 1.06 },
      ];
      const baseFreq = midiToFreq(69); // A4 brassy horn cluster

      for (const hit of hits) {
        const t0 = now + hit.start;
        const detunes = [-14, -4, 5, 16];
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(950, t0);
        filter.frequency.exponentialRampToValueAtTime(2400, t0 + hit.dur * 0.45);
        filter.frequency.exponentialRampToValueAtTime(1350, t0 + hit.dur);
        filter.Q.setValueAtTime(1.8, t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.24, t0 + 0.014);
        g.gain.setValueAtTime(0.2, t0 + hit.dur * 0.72);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + hit.dur);

        filter.connect(g);
        g.connect(out);

        for (const detune of detunes) {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(baseFreq * hit.pitchMul * 0.94, t0);
          osc.frequency.exponentialRampToValueAtTime(baseFreq * hit.pitchMul, t0 + 0.03);
          osc.detune.setValueAtTime(detune, t0);
          osc.connect(filter);
          osc.start(t0);
          osc.stop(t0 + hit.dur + 0.02);
        }
      }
    } catch {
      // Ignore
    }
  }

  public playCoin(streak = 1): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      const clampedStreak = clamp(Number.isFinite(streak) ? Math.floor(streak) : 1, 1, 12);
      const ladderIdx = Math.min(COIN_STREAK_LADDER.length - 1, clampedStreak - 1);
      const semitoneLift = COIN_STREAK_LADDER[ladderIdx]; // 0 -> +2 -> +4 -> +7 -> +9 -> +12
      const euphoriaTier = Math.max(0, clampedStreak - COIN_STREAK_LADDER.length); // 0..6 for streak 7..12

      // Classic gleaming Nintendo/Sega dual-tone coin chime (B5 -> E6) climbing the pentatonic ladder
      const notes = [83 + semitoneLift, 88 + semitoneLift];
      notes.forEach((midi, idx) => {
        const t0 = now + idx * 0.05;
        const freq = midiToFreq(midi);
        const dur = idx === 0 ? 0.068 : 0.24 + euphoriaTier * 0.015;

        // Core crisp coin tone
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(freq, t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(idx === 0 ? 5200 : 7800, t0);
        lp.frequency.exponentialRampToValueAtTime(2400, t0 + dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.2, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);

        // Gleaming harmonic shimmer overtone on the E6 ring-out (and subtle bright sheen on B5)
        const shimmer = ctx.createOscillator();
        shimmer.type = 'sine';
        shimmer.frequency.setValueAtTime(freq * 2, t0);

        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.0001, t0);
        sGain.gain.linearRampToValueAtTime(idx === 0 ? 0.055 : 0.1 + euphoriaTier * 0.006, t0 + 0.003);
        sGain.gain.exponentialRampToValueAtTime(0.0001, t0 + (idx === 0 ? 0.05 : 0.21));

        shimmer.connect(sGain);
        sGain.connect(out);
        shimmer.start(t0);
        shimmer.stop(t0 + (idx === 0 ? 0.065 : 0.23));
      });

      // High-streak crystalline bell sparkle tail (streaks 4..12)
      if (clampedStreak >= 4) {
        const glintStep = COIN_STREAK_LADDER[euphoriaTier % COIN_STREAK_LADDER.length];
        const glintMidi = Math.min(115, 95 + semitoneLift + (euphoriaTier > 0 ? glintStep * 0.5 : 0));
        const tGlint = now + 0.088;

        const glint = ctx.createOscillator();
        glint.type = 'sine';
        glint.frequency.setValueAtTime(midiToFreq(glintMidi), tGlint);

        const gGain = ctx.createGain();
        gGain.gain.setValueAtTime(0.0001, tGlint);
        gGain.gain.linearRampToValueAtTime(0.065 + euphoriaTier * 0.006, tGlint + 0.004);
        gGain.gain.exponentialRampToValueAtTime(0.0001, tGlint + 0.19);

        glint.connect(gGain);
        gGain.connect(out);
        glint.start(tGlint);
        glint.stop(tGlint + 0.21);
      }
    } catch {
      // Ignore
    }
  }

  public playLootSnatch(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Punchy bass thump
      const bass = ctx.createOscillator();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(165, now);
      bass.frequency.exponentialRampToValueAtTime(48, now + 0.14);
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.42, now);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      bass.connect(bGain);
      bGain.connect(out);
      bass.start(now);
      bass.stop(now + 0.2);

      // 2. Cash-register metallic shimmer
      const shimmerNotes = [84, 88, 91, 96]; // C6, E6, G6, C7
      shimmerNotes.forEach((midi, idx) => {
        const t0 = now + 0.02 + idx * 0.032;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const bell = ctx.createOscillator();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(midiToFreq(midi) * 2.01, t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.16, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.28);

        osc.connect(g);
        bell.connect(g);
        g.connect(out);
        osc.start(t0);
        bell.start(t0);
        osc.stop(t0 + 0.3);
        bell.stop(t0 + 0.3);
      });
    } catch {
      // Ignore
    }
  }

  public playRivalSteal(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Electric plasma zap
      const zap = ctx.createOscillator();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(1650, now);
      zap.frequency.exponentialRampToValueAtTime(220, now + 0.13);

      const mod = ctx.createOscillator();
      mod.type = 'square';
      mod.frequency.setValueAtTime(78, now);
      const modGain = ctx.createGain();
      modGain.gain.setValueAtTime(420, now);
      mod.connect(modGain);
      modGain.connect(zap.frequency);

      const zGain = ctx.createGain();
      zGain.gain.setValueAtTime(0.28, now);
      zGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      zap.connect(zGain);
      zGain.connect(out);
      zap.start(now);
      mod.start(now);
      zap.stop(now + 0.17);
      mod.stop(now + 0.17);

      // 2. Triumphant power chord stab
      const chord = [69, 73, 76, 81]; // A major triumphant lift
      chord.forEach((midi, idx) => {
        const t0 = now + 0.08 + idx * 0.025;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(4600, t0);
        lp.frequency.exponentialRampToValueAtTime(1600, t0 + 0.36);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);

        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.4);
      });
    } catch {
      // Ignore
    }
  }

  public playRelic(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // Legendary shimmering fanfare: C5 - E5 - G5 - B5 - D6 - G6
      const fanfare = [72, 76, 79, 83, 86, 91];
      fanfare.forEach((midi, idx) => {
        const t0 = now + idx * 0.065;
        const isFinal = idx === fanfare.length - 1;
        const dur = isFinal ? 0.85 : 0.35;
        const freq = midiToFreq(midi);

        const osc1 = ctx.createOscillator();
        osc1.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, t0);

        const osc2 = ctx.createOscillator();
        osc2.type = 'sawtooth';
        osc2.frequency.setValueAtTime(freq, t0);
        osc2.detune.setValueAtTime(9, t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(6800, t0);
        lp.frequency.exponentialRampToValueAtTime(1800, t0 + dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(isFinal ? 0.2 : 0.14, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(g);
        g.connect(out);

        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(t0 + dur + 0.03);
        osc2.stop(t0 + dur + 0.03);
      });
    } catch {
      // Ignore
    }
  }

  public playDroneWarning(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // Urgent dual-pulse cyber radar warning chirp
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.11;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(980, t0);
        osc.frequency.setValueAtTime(1320, t0 + 0.045);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1400, t0);
        bp.Q.setValueAtTime(2.0, t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.2, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);

        osc.connect(bp);
        bp.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.1);
      }
    } catch {
      // Ignore
    }
  }

  public playCrash(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Arcade impact thud
      const thud = ctx.createOscillator();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(140, now);
      thud.frequency.exponentialRampToValueAtTime(38, now + 0.22);

      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.45, now);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

      thud.connect(tGain);
      tGain.connect(out);
      thud.start(now);
      thud.stop(now + 0.27);

      // 2. Bouncy cartoon-arcade spring boing
      const boing = ctx.createOscillator();
      boing.type = 'triangle';
      boing.frequency.setValueAtTime(190, now + 0.02);
      boing.frequency.exponentialRampToValueAtTime(360, now + 0.1);
      boing.frequency.exponentialRampToValueAtTime(145, now + 0.21);
      boing.frequency.exponentialRampToValueAtTime(240, now + 0.32);

      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.0001, now + 0.02);
      bGain.gain.linearRampToValueAtTime(0.28, now + 0.04);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

      boing.connect(bGain);
      bGain.connect(out);
      boing.start(now + 0.02);
      boing.stop(now + 0.38);

      // 3. Soft filtered crunch noise
      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1100, now);
        lp.frequency.exponentialRampToValueAtTime(220, now + 0.22);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.22, now);
        nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

        noise.connect(lp);
        lp.connect(nGain);
        nGain.connect(out);
        noise.start(now);
        noise.stop(now + 0.26);
      }
    } catch {
      // Ignore
    }
  }

  public playCountdown(step: number): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      if (step <= 0) {
        // GO! Big triumphant neon synth blast
        const goNotes = [72, 76, 79, 84]; // C5 major + octave
        goNotes.forEach((midi) => {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(midiToFreq(midi), now);

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(6500, now);
          lp.frequency.exponentialRampToValueAtTime(1800, now + 0.42);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.16, now + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

          osc.connect(lp);
          lp.connect(g);
          g.connect(out);
          osc.start(now);
          osc.stop(now + 0.48);
        });
      } else {
        // 3, 2, 1 escalating arcade countdown pips
        const midi = step >= 3 ? 67 : step === 2 ? 69 : 71; // G4 -> A4 -> B4 -> GO(C5!)
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(midiToFreq(midi), now);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2800, now);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.21);
      }
    } catch {
      // Ignore
    }
  }

  public playCheckpoint(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // Crisp 3-note neon GPS chime
      const notes = [76, 79, 84]; // E5, G5, C6
      notes.forEach((midi, idx) => {
        const t0 = now + idx * 0.055;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.2, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      });
    } catch {
      // Ignore
    }
  }

  public playWinFanfare(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Celebratory synthwave victory arpeggio
      const melody = [
        { midi: 69, t: 0.0, d: 0.14 }, // A4
        { midi: 72, t: 0.1, d: 0.14 }, // C5
        { midi: 76, t: 0.2, d: 0.14 }, // E5
        { midi: 81, t: 0.3, d: 0.16 }, // A5
        { midi: 79, t: 0.44, d: 0.14 }, // G5
        { midi: 81, t: 0.56, d: 0.22 }, // A5
        { midi: 84, t: 0.72, d: 0.75 }, // C6 triumphant hold
      ];

      for (const note of melody) {
        const t0 = now + note.t;
        const freq = midiToFreq(note.midi);

        const osc1 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq, t0);
        osc1.detune.setValueAtTime(-6, t0);

        const osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq * 2, t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(5600, t0);
        lp.frequency.exponentialRampToValueAtTime(1600, t0 + note.d);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.16, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + note.d);

        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(g);
        g.connect(out);

        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(t0 + note.d + 0.03);
        osc2.stop(t0 + note.d + 0.03);
      }

      // 2. Staggered celebratory firework pops!
      const popTimes = [0.42, 0.76, 1.08, 1.34];
      for (const offset of popTimes) {
        const t0 = now + offset;

        // Firework punch
        const thump = ctx.createOscillator();
        thump.type = 'sine';
        thump.frequency.setValueAtTime(190 + Math.random() * 80, t0);
        thump.frequency.exponentialRampToValueAtTime(48, t0 + 0.11);
        const thGain = ctx.createGain();
        thGain.gain.setValueAtTime(0.22, t0);
        thGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
        thump.connect(thGain);
        thGain.connect(out);
        thump.start(t0);
        thump.stop(t0 + 0.14);

        // Sparkling crackle burst
        if (this.noiseBuffer) {
          const burst = ctx.createBufferSource();
          burst.buffer = this.noiseBuffer;

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(2800 + Math.random() * 2400, t0);
          bp.Q.setValueAtTime(1.1, t0);

          const bGain = ctx.createGain();
          bGain.gain.setValueAtTime(0.2, t0);
          bGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);

          burst.connect(bp);
          bp.connect(bGain);
          bGain.connect(out);
          burst.start(t0, Math.random() * 0.5);
          burst.stop(t0 + 0.28);
        }
      }
    } catch {
      // Ignore
    }
  }

  public playUiClick(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.045);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.15, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Ignore
    }
  }

  public playPurchase(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // Futuristic cha-ching upgrade chime
      const notes = [72, 76, 79, 84, 88]; // C5 E5 G5 C6 E6
      notes.forEach((midi, idx) => {
        const t0 = now + idx * 0.045;
        const osc = ctx.createOscillator();
        osc.type = idx >= 3 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.18, t0 + 0.007);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (idx === 4 ? 0.34 : 0.16));

        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + (idx === 4 ? 0.36 : 0.18));
      });
    } catch {
      // Ignore
    }
  }

  public playBoardCollect(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // Upbeat sparkling 2-note neon pickup chime (E5 -> B5) + octave sparkle
      const notes = [
        { midi: 76, delay: 0, dur: 0.14 }, // E5
        { midi: 83, delay: 0.068, dur: 0.26 }, // B5
      ];

      for (const note of notes) {
        const t0 = now + note.delay;
        const freq = midiToFreq(note.midi);

        // Warm neon triangle core
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);

        // Crisp octave shimmer overtone
        const sparkle = ctx.createOscillator();
        sparkle.type = 'sine';
        sparkle.frequency.setValueAtTime(freq * 2, t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(7600, t0);
        lp.frequency.exponentialRampToValueAtTime(2200, t0 + note.dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.22, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + note.dur);

        const sGain = ctx.createGain();
        sGain.gain.setValueAtTime(0.0001, t0);
        sGain.gain.linearRampToValueAtTime(0.11, t0 + 0.005);
        sGain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.dur * 0.85);

        osc.connect(lp);
        lp.connect(g);
        g.connect(out);

        sparkle.connect(sGain);
        sGain.connect(out);

        osc.start(t0);
        sparkle.start(t0);
        osc.stop(t0 + note.dur + 0.02);
        sparkle.stop(t0 + note.dur + 0.02);
      }

      // Subtle metallic highway-sign ping on grab
      const ping = ctx.createOscillator();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(2480, now);
      ping.frequency.exponentialRampToValueAtTime(1920, now + 0.055);
      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.0001, now);
      pGain.gain.linearRampToValueAtTime(0.09, now + 0.003);
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      ping.connect(pGain);
      pGain.connect(out);
      ping.start(now);
      ping.stop(now + 0.07);
    } catch {
      // Ignore
    }
  }

  public playBoardDeploy(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Dramatic punchy sub-drop impact
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(145, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.24);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.linearRampToValueAtTime(0.48, now + 0.01);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      sub.connect(subGain);
      subGain.connect(out);
      sub.start(now);
      sub.stop(now + 0.3);

      // 2. Rising electric synth power-up sweep (dual detuned saw + square)
      const sweepFilter = ctx.createBiquadFilter();
      sweepFilter.type = 'bandpass';
      sweepFilter.frequency.setValueAtTime(360, now);
      sweepFilter.frequency.exponentialRampToValueAtTime(3800, now + 0.34);
      sweepFilter.Q.setValueAtTime(2.2, now);

      const sweepGain = ctx.createGain();
      sweepGain.gain.setValueAtTime(0.0001, now);
      sweepGain.gain.linearRampToValueAtTime(0.24, now + 0.045);
      sweepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      sweepFilter.connect(sweepGain);
      sweepGain.connect(out);

      const sweepSpecs: Array<{ type: OscillatorType; detune: number }> = [
        { type: 'sawtooth', detune: -8 },
        { type: 'square', detune: 8 },
      ];
      for (const spec of sweepSpecs) {
        const osc = ctx.createOscillator();
        osc.type = spec.type;
        osc.detune.setValueAtTime(spec.detune, now);
        osc.frequency.setValueAtTime(195, now);
        osc.frequency.exponentialRampToValueAtTime(1180, now + 0.34);
        osc.connect(sweepFilter);
        osc.start(now);
        osc.stop(now + 0.44);
      }

      // 3. Air-surge whoosh layer
      if (this.noiseBuffer) {
        const whoosh = ctx.createBufferSource();
        whoosh.buffer = this.noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(480, now);
        bp.frequency.exponentialRampToValueAtTime(4200, now + 0.3);
        bp.Q.setValueAtTime(1.4, now);

        const wGain = ctx.createGain();
        wGain.gain.setValueAtTime(0.0001, now);
        wGain.gain.linearRampToValueAtTime(0.18, now + 0.07);
        wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

        whoosh.connect(bp);
        bp.connect(wGain);
        wGain.connect(out);
        whoosh.start(now, Math.random() * 0.4);
        whoosh.stop(now + 0.37);
      }

      // 4. Crisp board lock-in neon power chord at apex
      const lockChord = [69, 76, 81]; // A4, E5, A5
      lockChord.forEach((midi, idx) => {
        const t0 = now + 0.16 + idx * 0.018;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.13, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);

        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.32);
      });
    } catch {
      // Ignore
    }
  }

  public playBoardShieldBreak(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Forcefield impact absorb thump
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(190, now);
      thump.frequency.exponentialRampToValueAtTime(52, now + 0.16);

      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.36, now);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

      thump.connect(tGain);
      tGain.connect(out);
      thump.start(now);
      thump.stop(now + 0.21);

      // 2. Crystalline sci-fi energy shards shattering outward
      const shards = [
        { f0: 2640, f1: 1860, delay: 0.0, dur: 0.24 },
        { f0: 3320, f1: 2140, delay: 0.022, dur: 0.22 },
        { f0: 1980, f1: 1240, delay: 0.045, dur: 0.26 },
        { f0: 3960, f1: 2680, delay: 0.07, dur: 0.2 },
        { f0: 1520, f1: 880, delay: 0.095, dur: 0.25 },
      ];

      for (const shard of shards) {
        const t0 = now + shard.delay;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(shard.f0, t0);
        osc.frequency.exponentialRampToValueAtTime(shard.f1, t0 + shard.dur);

        const overtone = ctx.createOscillator();
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(shard.f0 * 1.414, t0);
        overtone.frequency.exponentialRampToValueAtTime(shard.f1 * 1.25, t0 + shard.dur * 0.8);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + shard.dur);

        osc.connect(g);
        overtone.connect(g);
        g.connect(out);

        osc.start(t0);
        overtone.start(t0);
        osc.stop(t0 + shard.dur + 0.02);
        overtone.stop(t0 + shard.dur + 0.02);
      }

      // 3. High-frequency electric plasma fizz burst
      if (this.noiseBuffer) {
        const fizz = ctx.createBufferSource();
        fizz.buffer = this.noiseBuffer;

        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(3200, now);
        hp.frequency.exponentialRampToValueAtTime(6400, now + 0.24);

        const fGain = ctx.createGain();
        fGain.gain.setValueAtTime(0.24, now);
        fGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

        fizz.connect(hp);
        hp.connect(fGain);
        fGain.connect(out);
        fizz.start(now, Math.random() * 0.5);
        fizz.stop(now + 0.28);
      }
    } catch {
      // Ignore
    }
  }

  public playRabidFan(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Playful arcade fan whoop / slide whistle with energetic vibrato
      const whoop = ctx.createOscillator();
      whoop.type = 'triangle';
      whoop.frequency.setValueAtTime(520, now);
      whoop.frequency.exponentialRampToValueAtTime(1420, now + 0.16);
      whoop.frequency.exponentialRampToValueAtTime(980, now + 0.28);
      whoop.frequency.exponentialRampToValueAtTime(1560, now + 0.38);

      const vib = ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(18, now);
      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(36, now);
      vib.connect(vibGain);
      vibGain.connect(whoop.frequency);

      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.0001, now);
      wGain.gain.linearRampToValueAtTime(0.22, now + 0.02);
      wGain.gain.setValueAtTime(0.18, now + 0.26);
      wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      whoop.connect(wGain);
      wGain.connect(out);
      whoop.start(now);
      vib.start(now);
      whoop.stop(now + 0.44);
      vib.stop(now + 0.44);

      // 2. Crisp stadium cheer whistle chirp
      const whistle = ctx.createOscillator();
      whistle.type = 'sine';
      whistle.frequency.setValueAtTime(2150, now + 0.03);
      whistle.frequency.exponentialRampToValueAtTime(2680, now + 0.15);
      whistle.frequency.exponentialRampToValueAtTime(2280, now + 0.24);

      const whGain = ctx.createGain();
      whGain.gain.setValueAtTime(0.0001, now + 0.03);
      whGain.gain.linearRampToValueAtTime(0.11, now + 0.055);
      whGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);

      whistle.connect(whGain);
      whGain.connect(out);
      whistle.start(now + 0.03);
      whistle.stop(now + 0.29);

      // 3. Energetic crowd cheer formant swell
      if (this.noiseBuffer) {
        const formants = [
          { freq: 920, q: 2.2, vol: 0.17 },
          { freq: 2150, q: 1.8, vol: 0.14 },
        ];
        for (const f of formants) {
          const crowd = ctx.createBufferSource();
          crowd.buffer = this.noiseBuffer;

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(f.freq * 0.85, now);
          bp.frequency.exponentialRampToValueAtTime(f.freq * 1.18, now + 0.2);
          bp.frequency.exponentialRampToValueAtTime(f.freq * 0.95, now + 0.46);
          bp.Q.setValueAtTime(f.q, now);

          const cGain = ctx.createGain();
          cGain.gain.setValueAtTime(0.0001, now);
          cGain.gain.linearRampToValueAtTime(f.vol, now + 0.1);
          cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

          crowd.connect(bp);
          bp.connect(cGain);
          cGain.connect(out);
          crowd.start(now, Math.random() * 0.4);
          crowd.stop(now + 0.5);
        }
      }
    } catch {
      // Ignore
    }
  }

  public playFanAutograph(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Confetti-popper snap!
      if (this.noiseBuffer) {
        const pop = ctx.createBufferSource();
        pop.buffer = this.noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(3400, now);
        bp.Q.setValueAtTime(0.9, now);

        const pGain = ctx.createGain();
        pGain.gain.setValueAtTime(0.28, now);
        pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

        pop.connect(bp);
        bp.connect(pGain);
        pGain.connect(out);
        pop.start(now, Math.random() * 0.5);
        pop.stop(now + 0.11);
      }

      // 2. Joyful celebratory major-9 confetti chord (C5 E5 G5 B5 D6)
      const chord = [72, 76, 79, 83, 86];
      chord.forEach((midi, idx) => {
        const t0 = now + idx * 0.022;
        const freq = midiToFreq(midi);

        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);

        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.48);
      });

      // 3. Cascading starlight autograph sparkles (G6 -> B6 -> D7 -> G7)
      const sparkles = [91, 95, 98, 103];
      sparkles.forEach((midi, idx) => {
        const t0 = now + 0.07 + idx * 0.036;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.11, t0 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);

        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.24);
      });
    } catch {
      // Ignore
    }
  }

  public playHugeRampBoost(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    // Ignite the soundtrack's excited shimmer right after a huge boost launch!
    this.leadBoostUntil = Math.max(this.leadBoostUntil, now + 5.5);

    try {
      // 1. Thunderous sub-bass air-cannon launch (impact punch + rising sub-boom)
      const cannon = ctx.createOscillator();
      cannon.type = 'sine';
      cannon.frequency.setValueAtTime(122, now);
      cannon.frequency.exponentialRampToValueAtTime(36, now + 0.16);
      cannon.frequency.exponentialRampToValueAtTime(168, now + 0.52);

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, now);
      cGain.gain.linearRampToValueAtTime(0.46, now + 0.012);
      cGain.gain.setValueAtTime(0.36, now + 0.22);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);

      cannon.connect(cGain);
      cGain.connect(out);
      cannon.start(now);
      cannon.stop(now + 0.65);

      // 2. Supersonic jet-turbine pitch sweep (140Hz -> 1100Hz) + afterburner air-rush
      const turbineFilter = ctx.createBiquadFilter();
      turbineFilter.type = 'bandpass';
      turbineFilter.frequency.setValueAtTime(320, now);
      turbineFilter.frequency.exponentialRampToValueAtTime(4200, now + 0.58);
      turbineFilter.Q.setValueAtTime(1.8, now);

      const turbineGain = ctx.createGain();
      turbineGain.gain.setValueAtTime(0.0001, now);
      turbineGain.gain.linearRampToValueAtTime(0.24, now + 0.06);
      turbineGain.gain.setValueAtTime(0.2, now + 0.36);
      turbineGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.68);

      turbineFilter.connect(turbineGain);
      turbineGain.connect(out);

      const turbineSpecs: Array<{ type: OscillatorType; detune: number }> = [
        { type: 'sawtooth', detune: -9 },
        { type: 'triangle', detune: 9 },
      ];
      for (const spec of turbineSpecs) {
        const osc = ctx.createOscillator();
        osc.type = spec.type;
        osc.detune.setValueAtTime(spec.detune, now);
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(1100, now + 0.58);
        osc.connect(turbineFilter);
        osc.start(now);
        osc.stop(now + 0.7);
      }

      if (this.noiseBuffer) {
        const jet = ctx.createBufferSource();
        jet.buffer = this.noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(340, now);
        bp.frequency.exponentialRampToValueAtTime(5600, now + 0.56);
        bp.Q.setValueAtTime(1.4, now);

        const jGain = ctx.createGain();
        jGain.gain.setValueAtTime(0.0001, now);
        jGain.gain.linearRampToValueAtTime(0.25, now + 0.09);
        jGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

        jet.connect(bp);
        bp.connect(jGain);
        jGain.connect(out);
        jet.start(now, Math.random() * 0.4);
        jet.stop(now + 0.75);
      }

      // 3. Shimmering ascending major-9th neon fanfare chord (C5, E5, G5, B5, D6, G6)
      const maj9Chord = [72, 76, 79, 83, 86, 91];
      maj9Chord.forEach((midi, idx) => {
        const t0 = now + 0.07 + idx * 0.036;
        const freq = midiToFreq(midi);

        const osc1 = ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(freq * 0.98, t0);
        osc1.frequency.exponentialRampToValueAtTime(freq, t0 + 0.08);
        osc1.detune.setValueAtTime(-6, t0);

        const osc2 = ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(freq, t0);
        osc2.detune.setValueAtTime(6, t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(6600, t0);
        lp.frequency.exponentialRampToValueAtTime(1900, t0 + 0.85);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.095, t0 + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.88);

        osc1.connect(lp);
        osc2.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc1.start(t0);
        osc2.start(t0);
        osc1.stop(t0 + 0.92);
        osc2.stop(t0 + 0.92);
      });

      // 4. High-altitude crystalline sparkle shimmer at launch apex
      const sparkles = [91, 95, 98, 100, 103]; // G6, B6, D7, E7, G7
      sparkles.forEach((midi, idx) => {
        const t0 = now + 0.28 + idx * 0.048;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToFreq(midi), t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.095, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);

        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.34);
      });
    } catch {
      // Ignore
    }
  }

  public playSidetrackEnter(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Quick neon warp-whoosh (resonant air-zip + liquid synth sweep)
      if (this.noiseBuffer) {
        const whoosh = ctx.createBufferSource();
        whoosh.buffer = this.noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(520, now);
        bp.frequency.exponentialRampToValueAtTime(4400, now + 0.22);
        bp.Q.setValueAtTime(2.0, now);

        const wGain = ctx.createGain();
        wGain.gain.setValueAtTime(0.0001, now);
        wGain.gain.linearRampToValueAtTime(0.2, now + 0.04);
        wGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

        whoosh.connect(bp);
        bp.connect(wGain);
        wGain.connect(out);
        whoosh.start(now, Math.random() * 0.4);
        whoosh.stop(now + 0.28);
      }

      const warp = ctx.createOscillator();
      warp.type = 'sine';
      warp.frequency.setValueAtTime(320, now);
      warp.frequency.exponentialRampToValueAtTime(1280, now + 0.14);
      warp.frequency.exponentialRampToValueAtTime(880, now + 0.24);

      const warpGain = ctx.createGain();
      warpGain.gain.setValueAtTime(0.0001, now);
      warpGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
      warpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      warp.connect(warpGain);
      warpGain.connect(out);
      warp.start(now);
      warp.stop(now + 0.28);

      // 2. Exciting secret-route discovery chime (E5 -> G#5 -> B5 -> E6 sparkling bell motif!)
      const secretChime = [76, 80, 83, 88];
      secretChime.forEach((midi, idx) => {
        const t0 = now + 0.045 + idx * 0.048;
        const freq = midiToFreq(midi);
        const isLast = idx === secretChime.length - 1;
        const dur = isLast ? 0.42 : 0.18;

        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);

        const bell = ctx.createOscillator();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(freq * 2, t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(isLast ? 0.2 : 0.16, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        const bGain = ctx.createGain();
        bGain.gain.setValueAtTime(0.0001, t0);
        bGain.gain.linearRampToValueAtTime(isLast ? 0.11 : 0.08, t0 + 0.005);
        bGain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.85);

        osc.connect(g);
        g.connect(out);
        bell.connect(bGain);
        bGain.connect(out);

        osc.start(t0);
        bell.start(t0);
        osc.stop(t0 + dur + 0.02);
        bell.stop(t0 + dur + 0.02);
      });
    } catch {
      // Ignore
    }
  }

  public playSpecialPrize(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Rapid sparkling arcade treasure arpeggio (C5 -> E5 -> G5 -> B5 -> C6 -> E6 -> G6 -> C7)
      const arpNotes = [72, 76, 79, 83, 84, 88, 91, 96];
      arpNotes.forEach((midi, idx) => {
        const t0 = now + idx * 0.036;
        const freq = midiToFreq(midi);
        const dur = idx === arpNotes.length - 1 ? 0.45 : 0.16;

        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(freq, t0);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(6800, t0);
        lp.frequency.exponentialRampToValueAtTime(2200, t0 + dur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.14, t0 + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      });

      // 2. Brassy triumphant jackpot chord (C4 bass + C5, E5, G5, B5, D6 detuned synth brass!)
      const chordStart = now + 0.22;
      const bass = ctx.createOscillator();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(midiToFreq(48), chordStart); // C3 punch
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.0001, chordStart);
      bGain.gain.linearRampToValueAtTime(0.32, chordStart + 0.015);
      bGain.gain.exponentialRampToValueAtTime(0.0001, chordStart + 0.65);
      bass.connect(bGain);
      bGain.connect(out);
      bass.start(chordStart);
      bass.stop(chordStart + 0.68);

      const brassNotes = [60, 67, 72, 76, 79, 86]; // C4, G4, C5, E5, G5, D6
      const brassFilter = ctx.createBiquadFilter();
      brassFilter.type = 'lowpass';
      brassFilter.frequency.setValueAtTime(1200, chordStart);
      brassFilter.frequency.exponentialRampToValueAtTime(5400, chordStart + 0.075);
      brassFilter.frequency.exponentialRampToValueAtTime(1750, chordStart + 0.78);
      brassFilter.Q.setValueAtTime(1.6, chordStart);

      const brassGain = ctx.createGain();
      brassGain.gain.setValueAtTime(0.0001, chordStart);
      brassGain.gain.linearRampToValueAtTime(0.22, chordStart + 0.03);
      brassGain.gain.setValueAtTime(0.18, chordStart + 0.42);
      brassGain.gain.exponentialRampToValueAtTime(0.0001, chordStart + 0.82);

      brassFilter.connect(brassGain);
      brassGain.connect(out);

      brassNotes.forEach((midi, idx) => {
        const freq = midiToFreq(midi);
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, chordStart);
        osc.detune.setValueAtTime((idx % 2 === 0 ? -1 : 1) * 8, chordStart);
        osc.connect(brassFilter);
        osc.start(chordStart);
        osc.stop(chordStart + 0.85);
      });

      // 3. Cascading golden bell chimes shimmering down in victory glitter
      const goldenBells = [96, 91, 95, 98, 100, 103, 108]; // C7, G6, B6, D7, E7, G7, C8
      goldenBells.forEach((midi, idx) => {
        const t0 = now + 0.28 + idx * 0.062;
        const freq = midiToFreq(midi);

        const bell = ctx.createOscillator();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(freq, t0);

        const overtone = ctx.createOscillator();
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 1.5, t0);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.1, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);

        const oGain = ctx.createGain();
        oGain.gain.setValueAtTime(0.0001, t0);
        oGain.gain.linearRampToValueAtTime(0.04, t0 + 0.004);
        oGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

        bell.connect(g);
        g.connect(out);
        overtone.connect(oGain);
        oGain.connect(out);

        bell.start(t0);
        overtone.start(t0);
        bell.stop(t0 + 0.36);
        overtone.stop(t0 + 0.18);
      });
    } catch {
      // Ignore
    }
  }

  public playSectionShift(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    const now = ctx.currentTime;

    try {
      // 1. Sleek aerodynamic neon filter-whoosh
      if (this.noiseBuffer) {
        const air = ctx.createBufferSource();
        air.buffer = this.noiseBuffer;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(280, now);
        bp.frequency.exponentialRampToValueAtTime(4800, now + 0.19);
        bp.frequency.exponentialRampToValueAtTime(1250, now + 0.42);
        bp.Q.setValueAtTime(2.2, now);

        const aGain = ctx.createGain();
        aGain.gain.setValueAtTime(0.0001, now);
        aGain.gain.linearRampToValueAtTime(0.24, now + 0.08);
        aGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);

        air.connect(bp);
        bp.connect(aGain);
        aGain.connect(out);
        air.start(now, Math.random() * 0.4);
        air.stop(now + 0.47);
      }

      // 2. Crisp aerodynamic punch sub-thump on zone entry
      const punch = ctx.createOscillator();
      punch.type = 'sine';
      punch.frequency.setValueAtTime(140, now + 0.06);
      punch.frequency.exponentialRampToValueAtTime(46, now + 0.24);

      const pGain = ctx.createGain();
      pGain.gain.setValueAtTime(0.0001, now + 0.06);
      pGain.gain.linearRampToValueAtTime(0.32, now + 0.072);
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);

      punch.connect(pGain);
      pGain.connect(out);
      punch.start(now + 0.06);
      punch.stop(now + 0.29);

      // 3. Bright wide neon synth chord hit (Aadd9 sheen: A4, E5, A5, B5, E6)
      const hitStart = now + 0.065;
      const chordNotes = [69, 76, 81, 83, 88];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(7200, hitStart);
      lp.frequency.exponentialRampToValueAtTime(1800, hitStart + 0.52);
      lp.Q.setValueAtTime(1.4, hitStart);

      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.0001, hitStart);
      cGain.gain.linearRampToValueAtTime(0.22, hitStart + 0.014);
      cGain.gain.exponentialRampToValueAtTime(0.0001, hitStart + 0.55);

      lp.connect(cGain);
      cGain.connect(out);

      chordNotes.forEach((midi, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), hitStart);
        osc.detune.setValueAtTime((idx - 2) * 5, hitStart);
        osc.connect(lp);
        osc.start(hitStart);
        osc.stop(hitStart + 0.58);
      });
    } catch {
      // Ignore
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PAC-MAN CASH CHOMP MINI-GAME ARCADE SFX
  // ═══════════════════════════════════════════════════════════════════════════

  private pacChompToggle = false;

  public playPacChomp(isGold = false): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    try {
      const now = ctx.currentTime;
      this.pacChompToggle = !this.pacChompToggle;
      const startHz = this.pacChompToggle ? (isGold ? 520 : 410) : (isGold ? 640 : 510);
      const endHz = this.pacChompToggle ? (isGold ? 880 : 690) : (isGold ? 460 : 370);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(startHz, now);
      osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.065);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.085);
    } catch {
      // Ignore
    }
  }

  public playPacBill(value: number): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    try {
      const now = ctx.currentTime;
      const baseMidi = value >= 100 ? 79 : value >= 50 ? 76 : value >= 20 ? 74 : 72;
      const notes = [baseMidi, baseMidi + 4, baseMidi + 7];
      notes.forEach((m, i) => {
        const t = now + i * 0.036;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToFreq(m), t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    } catch {
      // Ignore
    }
  }

  public playPacPowerUp(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    try {
      const now = ctx.currentTime;
      const arp = [60, 64, 67, 72, 76, 79, 84];
      arp.forEach((m, i) => {
        const t = now + i * 0.04;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(m), t);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3400, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.16, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    } catch {
      // Ignore
    }
  }

  public playPacEatEnemy(comboStep = 1): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    try {
      const now = ctx.currentTime;
      const pitchBoost = Math.min(4, Math.max(1, comboStep)) * 75;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(280 + pitchBoost, now);
      osc.frequency.exponentialRampToValueAtTime(980 + pitchBoost * 1.4, now + 0.16);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // Ignore
    }
  }

  public playPacHit(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.42);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.48);
    } catch {
      // Ignore
    }
  }

  public playPacLevelClear(): void {
    const bus = this.getReadySfxBus();
    if (!bus) return;
    const { ctx, out } = bus;
    try {
      const now = ctx.currentTime;
      const melody = [64, 67, 72, 76, 79, 84];
      melody.forEach((m, i) => {
        const t = now + i * 0.075;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(m), t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.2, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        osc.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + 0.28);
      });
    } catch {
      // Ignore
    }
  }
}

export const audioEngine = new AudioEngine();
