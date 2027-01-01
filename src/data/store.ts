import type {
  CharacterBodyType,
  PlayerSaveData,
  RaceCategoryId,
  ReplayFrame,
  RunResult,
  SavedReplay,
  StopRecord,
} from '../types';
import {
  BODY_COLORS,
  CREW_PRESETS,
  HAIR_STYLES,
  JACKETS,
  SHADES,
  TRAFFIC_SIGN_BOARDS,
} from './gear';
import {
  ALL_500_RACES,
  RACE_CATEGORIES,
  TOTAL_RACE_COUNT,
  getBaseStopId,
  getCategoryIdFromRaceId,
  getRacesForCategory,
  getRacesForStop,
  hasRaceId,
  makeRaceId,
} from './raceCatalog';
import { ROUTE_STOPS, TOUR_BOARDS, getTourById } from './routes';

const SAVE_STORAGE_KEY = 'neon_pegman_route_blaze_v1';
const REPLAY_STORAGE_KEY = 'neon_pegman_route_blaze_replays_v1';
const MAX_MEMORY_REPLAYS = 10;
const MAX_PERSISTED_REPLAYS = 3;
const MAX_REPLAY_STORAGE_CHARS = 1_200_000;
export const MAX_SURFBOARD_STOCK = 333;

export type GearCategory = 'body' | 'hair' | 'shades' | 'jacket' | 'board' | 'crew';
export type SettingKey = keyof PlayerSaveData['settings'];
export type StoreListener = (state: PlayerSaveData) => void;

function createDefaultSaveData(): PlayerSaveData {
  return {
    cash: 1200,
    totalScore: 0,
    surfboardStock: 0,
    currentStopId: 'FL',
    activeTourId: 'all_50_usa',
    activeCategoryId: 'sunset_cruiser',
    freeRoamAllStates: true,
    ownedBodies: BODY_COLORS.filter((b) => b.price === 0).map((b) => b.id),
    ownedHairs: HAIR_STYLES.filter((h) => h.price === 0).map((h) => h.id),
    ownedShades: SHADES.filter((s) => s.price === 0).map((s) => s.id),
    ownedJackets: JACKETS.filter((j) => j.price === 0).map((j) => j.id),
    ownedBoards: TRAFFIC_SIGN_BOARDS.filter((b) => b.price === 0).map((b) => b.id),
    ownedCrews: CREW_PRESETS.filter((c) => c.price === 0).map((c) => c.id),
    equipped: {
      crewId: 'blaze',
      bodyColorId: 'maps_yellow',
      hairId: 'flaming_inferno',
      shadesId: 'aviator_neon',
      jacketId: 'flame_moto',
      boardId: 'green_i95_exit',
    },
    records: {},
    settings: {
      musicEnabled: true,
      sfxEnabled: true,
      bloomEnabled: !(
        typeof window !== 'undefined' &&
        (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
          window.innerWidth <= 900)
      ),
    },
  };
}

function mergeUnique(defaults: string[], loaded: unknown): string[] {
  const set = new Set<string>(defaults);
  if (Array.isArray(loaded)) {
    for (const item of loaded) {
      if (typeof item === 'string' && item.length > 0) {
        set.add(item);
      }
    }
  }
  return Array.from(set);
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function compactReplayForStorage(replay: SavedReplay): SavedReplay {
  const maxFrames = 600;
  const stride = replay.frames.length > maxFrames ? Math.ceil(replay.frames.length / maxFrames) : 1;
  const compactFrames: ReplayFrame[] = [];

  for (let i = 0; i < replay.frames.length; i += stride) {
    const f = replay.frames[i];
    compactFrames.push({
      t: round3(f.t),
      px: round3(f.px),
      py: round3(f.py),
      pz: round3(f.pz),
      rx: round3(f.rx),
      ry: round3(f.ry),
      rz: round3(f.rz),
      boardTilt: round3(f.boardTilt),
      boardActive: typeof f.boardActive === 'boolean' ? f.boardActive : true,
      speed: round3(f.speed),
      airborne: f.airborne,
      animType: f.animType,
      animProgress: round3(f.animProgress),
      flameBoost: round3(f.flameBoost),
      inSnatchZone: f.inSnatchZone,
      isHighlight: f.isHighlight,
      rivals: f.rivals.map((r) => ({
        x: round3(r.x),
        y: round3(r.y),
        z: round3(r.z),
        hasBag: r.hasBag,
      })),
      ...(f.callout ? { callout: f.callout } : {}),
    });
  }

  return {
    ...replay,
    equipped: { ...replay.equipped },
    frames: compactFrames,
  };
}

export class GameStore {
  private state: PlayerSaveData;
  private replays: SavedReplay[] = [];
  private listeners = new Set<StoreListener>();

  constructor() {
    this.state = this.loadState();
    this.replays = this.loadReplays();
  }

  private getStorage(): Storage | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
    } catch {
      // Storage unavailable (e.g. privacy sandbox)
    }
    return null;
  }

  private loadState(): PlayerSaveData {
    const defaults = createDefaultSaveData();
    const storage = this.getStorage();
    if (!storage) return defaults;

    try {
      const raw = storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;

      const validBaseIds = new Set(ROUTE_STOPS.map((s) => s.id));
      const validTourIds = new Set(TOUR_BOARDS.map((t) => t.id));
      const validCategoryIds = new Set<RaceCategoryId>(RACE_CATEGORIES.map((c) => c.id));

      const rawStopId = typeof parsed.currentStopId === 'string' ? getBaseStopId(parsed.currentStopId) : '';
      const validCurrentStop = validBaseIds.has(rawStopId) ? rawStopId : defaults.currentStopId;
      const validCategory =
        typeof parsed.activeCategoryId === 'string' &&
        validCategoryIds.has(parsed.activeCategoryId as RaceCategoryId)
          ? (parsed.activeCategoryId as RaceCategoryId)
          : defaults.activeCategoryId;

      return {
        cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? parsed.cash : defaults.cash,
        totalScore:
          typeof parsed.totalScore === 'number' && Number.isFinite(parsed.totalScore)
            ? parsed.totalScore
            : defaults.totalScore,
        surfboardStock:
          typeof parsed.surfboardStock === 'number' && Number.isFinite(parsed.surfboardStock)
            ? Math.max(0, Math.min(MAX_SURFBOARD_STOCK, Math.floor(parsed.surfboardStock)))
            : defaults.surfboardStock,
        currentStopId: validCurrentStop,
        activeTourId:
          typeof parsed.activeTourId === 'string' && validTourIds.has(parsed.activeTourId)
            ? parsed.activeTourId
            : defaults.activeTourId,
        activeCategoryId: validCategory,
        freeRoamAllStates:
          typeof parsed.freeRoamAllStates === 'boolean'
            ? parsed.freeRoamAllStates
            : defaults.freeRoamAllStates,
        ownedBodies: mergeUnique(defaults.ownedBodies, parsed.ownedBodies),
        ownedHairs: mergeUnique(defaults.ownedHairs, parsed.ownedHairs),
        ownedShades: mergeUnique(defaults.ownedShades, parsed.ownedShades),
        ownedJackets: mergeUnique(defaults.ownedJackets, parsed.ownedJackets),
        ownedBoards: mergeUnique(defaults.ownedBoards, parsed.ownedBoards),
        ownedCrews: mergeUnique(defaults.ownedCrews, parsed.ownedCrews),
        equipped: (() => {
          const resetKey = 'stackman_all_white_v2';
          if (!storage.getItem(resetKey)) {
            try {
              storage.setItem(resetKey, '1');
            } catch {
              // ignore storage quota errors
            }
            return {
              crewId: defaults.equipped.crewId,
              bodyColorId: defaults.equipped.bodyColorId,
              hairId: parsed.equipped?.hairId ?? defaults.equipped.hairId,
              shadesId: parsed.equipped?.shadesId ?? defaults.equipped.shadesId,
              jacketId: defaults.equipped.jacketId,
              boardId: parsed.equipped?.boardId ?? defaults.equipped.boardId,
            };
          }
          return {
            crewId: parsed.equipped?.crewId ?? defaults.equipped.crewId,
            bodyColorId: parsed.equipped?.bodyColorId ?? defaults.equipped.bodyColorId,
            hairId: parsed.equipped?.hairId ?? defaults.equipped.hairId,
            shadesId: parsed.equipped?.shadesId ?? defaults.equipped.shadesId,
            jacketId: parsed.equipped?.jacketId ?? defaults.equipped.jacketId,
            boardId: parsed.equipped?.boardId ?? defaults.equipped.boardId,
            bodyType: parsed.equipped?.bodyType,
            customSuitColor: parsed.equipped?.customSuitColor,
            customBodyColor: parsed.equipped?.customBodyColor,
          };
        })(),
        records:
          parsed.records && typeof parsed.records === 'object' ? { ...parsed.records } : {},
        settings: {
          musicEnabled: parsed.settings?.musicEnabled ?? defaults.settings.musicEnabled,
          sfxEnabled: parsed.settings?.sfxEnabled ?? defaults.settings.sfxEnabled,
          bloomEnabled: parsed.settings?.bloomEnabled ?? defaults.settings.bloomEnabled,
        },
      };
    } catch {
      return defaults;
    }
  }

  private saveState(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota or privacy errors gracefully
    }
  }

  private loadReplays(): SavedReplay[] {
    const storage = this.getStorage();
    if (!storage) return [];
    try {
      const raw = storage.getItem(REPLAY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (r): r is SavedReplay =>
            Boolean(r) &&
            typeof r.id === 'string' &&
            typeof r.stopId === 'string' &&
            Array.isArray(r.frames)
        )
        .map((r) => ({
          ...r,
          frames: r.frames.map((f) => ({
            ...f,
            boardActive: typeof f.boardActive === 'boolean' ? f.boardActive : true,
          })),
        }));
    } catch {
      return [];
    }
  }

  private persistReplays(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      const compactList = this.replays
        .slice(0, MAX_PERSISTED_REPLAYS)
        .map((r) => compactReplayForStorage(r));

      while (compactList.length > 0) {
        const serialized = JSON.stringify(compactList);
        if (serialized.length <= MAX_REPLAY_STORAGE_CHARS) {
          storage.setItem(REPLAY_STORAGE_KEY, serialized);
          return;
        }
        compactList.pop();
      }
      storage.removeItem(REPLAY_STORAGE_KEY);
    } catch {
      // Ignore quota errors safely; in-memory replays remain available
    }
  }

  private notify(): void {
    const snapshot = this.getState();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private getOwnedArray(category: GearCategory): string[] {
    switch (category) {
      case 'body':
        return this.state.ownedBodies;
      case 'hair':
        return this.state.ownedHairs;
      case 'shades':
        return this.state.ownedShades;
      case 'jacket':
        return this.state.ownedJackets;
      case 'board':
        return this.state.ownedBoards;
      case 'crew':
        return this.state.ownedCrews;
    }
  }

  getState(): PlayerSaveData {
    return this.state;
  }

  subscribe(fn: StoreListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  isOwned(category: GearCategory, id: string): boolean {
    if (category === 'crew') {
      const p = CREW_PRESETS.find((c) => c.id === id);
      if (p && p.price === 0) return true;
    }
    return this.getOwnedArray(category).includes(id);
  }

  buyItem(category: GearCategory, id: string, price: number): boolean {
    const owned = this.getOwnedArray(category);
    if (owned.includes(id)) {
      return this.equipItem(category, id);
    }
    const safePrice = Math.max(0, Math.floor(price));
    if (this.state.cash < safePrice) {
      return false;
    }

    this.state.cash -= safePrice;
    owned.push(id);

    if (category === 'crew') {
      this.equipCrew(id);
    } else {
      this.equipItem(category, id);
    }
    return true;
  }

  setBodyType(bodyType: CharacterBodyType): void {
    this.state.equipped.bodyType = bodyType;
    this.saveState();
    this.notify();
  }

  setCustomAvatarColors(suitColor?: string, bodyColor?: string): void {
    if (suitColor !== undefined) {
      if (suitColor) this.state.equipped.customSuitColor = suitColor;
      else delete this.state.equipped.customSuitColor;
    }
    if (bodyColor !== undefined) {
      if (bodyColor) this.state.equipped.customBodyColor = bodyColor;
      else delete this.state.equipped.customBodyColor;
    }
    this.saveState();
    this.notify();
  }

  equipItem(category: GearCategory, id: string): boolean {
    if (category === 'crew') {
      return this.equipCrew(id);
    }
    if (!this.isOwned(category, id)) {
      return false;
    }

    switch (category) {
      case 'body':
        this.state.equipped.bodyColorId = id;
        delete this.state.equipped.customBodyColor;
        break;
      case 'hair':
        this.state.equipped.hairId = id;
        break;
      case 'shades':
        this.state.equipped.shadesId = id;
        break;
      case 'jacket':
        this.state.equipped.jacketId = id;
        delete this.state.equipped.customSuitColor;
        break;
      case 'board':
        this.state.equipped.boardId = id;
        break;
    }

    this.saveState();
    this.notify();
    return true;
  }

  equipCrew(crewId: string): boolean {
    const preset = CREW_PRESETS.find((c) => c.id === crewId);
    if (!preset) return false;
    if (!this.state.ownedCrews.includes(crewId)) {
      if (preset.price === 0) {
        this.state.ownedCrews.push(crewId);
      } else {
        return false;
      }
    }

    // Ensure all signature gear from the owned crew preset is also unlocked
    if (!this.state.ownedBodies.includes(preset.equipped.bodyColorId)) {
      this.state.ownedBodies.push(preset.equipped.bodyColorId);
    }
    if (!this.state.ownedHairs.includes(preset.equipped.hairId)) {
      this.state.ownedHairs.push(preset.equipped.hairId);
    }
    if (!this.state.ownedShades.includes(preset.equipped.shadesId)) {
      this.state.ownedShades.push(preset.equipped.shadesId);
    }
    if (!this.state.ownedJackets.includes(preset.equipped.jacketId)) {
      this.state.ownedJackets.push(preset.equipped.jacketId);
    }
    if (!this.state.ownedBoards.includes(preset.equipped.boardId)) {
      this.state.ownedBoards.push(preset.equipped.boardId);
    }

    this.state.equipped = { ...preset.equipped };
    this.saveState();
    this.notify();
    return true;
  }

  setCurrentStop(stopId: string): void {
    const baseId = getBaseStopId(stopId);
    const exists = ROUTE_STOPS.some((s) => s.id === baseId);
    if (!exists) return;
    if (hasRaceId(stopId)) {
      const catId = getCategoryIdFromRaceId(stopId);
      if (catId !== this.state.activeCategoryId && stopId.includes('::')) {
        this.state.activeCategoryId = catId;
      }
    }
    if (this.state.currentStopId === baseId) {
      this.saveState();
      this.notify();
      return;
    }
    this.state.currentStopId = baseId;
    this.saveState();
    this.notify();
  }

  setActiveCategory(categoryId: RaceCategoryId): void {
    const exists = RACE_CATEGORIES.some((c) => c.id === categoryId);
    if (!exists) return;
    if (this.state.activeCategoryId === categoryId) return;
    this.state.activeCategoryId = categoryId;
    this.saveState();
    this.notify();
  }

  setActiveTour(tourId: string): void {
    const exists = TOUR_BOARDS.some((t) => t.id === tourId);
    if (!exists) return;
    if (this.state.activeTourId === tourId) return;
    this.state.activeTourId = tourId;
    this.saveState();
    this.notify();
  }

  addCash(amount: number): void {
    const safe = Math.max(0, Math.round(amount));
    if (safe <= 0) return;
    this.state.cash += safe;
    this.saveState();
    this.notify();
  }

  toggleFreeRoam(): boolean {
    this.state.freeRoamAllStates = !this.state.freeRoamAllStates;
    this.saveState();
    this.notify();
    return this.state.freeRoamAllStates;
  }

  toggleSetting(key: SettingKey): boolean {
    this.state.settings[key] = !this.state.settings[key];
    this.saveState();
    this.notify();
    return this.state.settings[key];
  }

  recordRunResult(result: RunResult): {
    isNewBestScore: boolean;
    isNewConquest: boolean;
    tourBonusAwarded: number;
  } {
    const raceId = result.stop.id;
    const baseId = getBaseStopId(raceId);
    const catId = getCategoryIdFromRaceId(raceId);
    const prev: StopRecord | undefined = this.state.records[raceId];

    // Check which tours were already complete in this category before this run
    const previouslyCompleteTours = new Set<string>(
      TOUR_BOARDS.filter((tour) =>
        tour.stopIds.every((id) => Boolean(this.state.records[makeRaceId(id, catId)]?.completed))
      ).map((tour) => tour.id)
    );

    const isNewConquest = !prev?.completed;
    const isNewBestScore = !prev || result.score > prev.bestScore;

    const updatedRecord: StopRecord = {
      stopId: raceId,
      completed: true,
      bestScore: prev ? Math.max(prev.bestScore, result.score) : result.score,
      bestTime:
        prev && prev.bestTime > 0
          ? Math.min(prev.bestTime, result.timeSeconds)
          : result.timeSeconds,
      bestPlace: prev ? Math.min(prev.bestPlace, result.place) : result.place,
      relicSnatched: Boolean(prev?.relicSnatched || result.relicSnatched),
      stars: (prev ? Math.max(prev.stars, result.stars) : result.stars) as 0 | 1 | 2 | 3,
    };

    this.state.records[raceId] = updatedRecord;
    this.state.cash += Math.max(0, Math.round(result.cashEarned));
    this.state.totalScore += Math.max(0, Math.round(result.score));
    this.state.currentStopId = baseId;
    this.state.activeCategoryId = catId;

    // Award tour completion bonus if any tour was newly completed in this category
    let tourBonusAwarded = 0;
    for (const tour of TOUR_BOARDS) {
      if (previouslyCompleteTours.has(tour.id)) continue;
      const nowComplete = tour.stopIds.every((id) =>
        Boolean(this.state.records[makeRaceId(id, catId)]?.completed)
      );
      if (nowComplete) {
        tourBonusAwarded += tour.bonusCash;
      }
    }
    if (tourBonusAwarded > 0) {
      this.state.cash += tourBonusAwarded;
    }

    // Store replay in memory and persist compact last 3
    if (result.replay) {
      this.replays = [
        result.replay,
        ...this.replays.filter((r) => r.id !== result.replay.id),
      ].slice(0, MAX_MEMORY_REPLAYS);
      this.persistReplays();
    }

    this.saveState();
    this.notify();

    return { isNewBestScore, isNewConquest, tourBonusAwarded };
  }

  getReplays(): SavedReplay[] {
    return this.replays;
  }

  getLatestReplay(): SavedReplay | null {
    return this.replays.length > 0 ? this.replays[0] : null;
  }

  /** Total completed races across ALL 500 categorized races */
  getCompletedRaceCount(): number {
    let count = 0;
    for (const race of ALL_500_RACES) {
      if (this.state.records[race.id]?.completed) count++;
    }
    return count;
  }

  getTotalRaceCount(): number {
    return TOTAL_RACE_COUNT;
  }

  getCategoryProgress(categoryId: RaceCategoryId): { completed: number; total: number } {
    const races = getRacesForCategory(categoryId);
    let completed = 0;
    for (const r of races) {
      if (this.state.records[r.id]?.completed) completed++;
    }
    return { completed, total: races.length };
  }

  getStopCategoryProgress(baseStopId: string): { completed: number; total: number } {
    const races = getRacesForStop(baseStopId);
    let completed = 0;
    for (const r of races) {
      if (this.state.records[r.id]?.completed) completed++;
    }
    return { completed, total: races.length };
  }

  getConqueredCount(): number {
    let count = 0;
    for (const stop of ROUTE_STOPS) {
      const anyCompleted = getRacesForStop(stop.id).some(
        (r) => Boolean(this.state.records[r.id]?.completed)
      );
      if (anyCompleted) count++;
    }
    return count;
  }

  getConqueredBreakdown(): {
    total: number;
    usa: number;
    mexico: number;
    racesCompleted: number;
    racesTotal: number;
  } {
    let usa = 0;
    let mexico = 0;
    for (const stop of ROUTE_STOPS) {
      const anyCompleted = getRacesForStop(stop.id).some(
        (r) => Boolean(this.state.records[r.id]?.completed)
      );
      if (anyCompleted) {
        if (stop.country === 'USA') usa++;
        else mexico++;
      }
    }
    return {
      total: usa + mexico,
      usa,
      mexico,
      racesCompleted: this.getCompletedRaceCount(),
      racesTotal: TOTAL_RACE_COUNT,
    };
  }

  getTourProgress(
    tourId?: string,
    categoryId?: RaceCategoryId
  ): { completed: number; total: number } {
    const tour = getTourById(tourId ?? this.state.activeTourId);
    const catId = categoryId ?? this.state.activeCategoryId;
    let completed = 0;
    let total = 0;
    for (const id of tour.stopIds) {
      const raceId = makeRaceId(id, catId);
      if (!hasRaceId(raceId)) continue;
      total++;
      if (this.state.records[raceId]?.completed) completed++;
    }
    return { completed, total };
  }

  getSurfboardStock(): number {
    return Math.max(0, Math.min(MAX_SURFBOARD_STOCK, Math.floor(this.state.surfboardStock || 0)));
  }

  addSurfboards(amount: number): number {
    const safeAdd = Math.max(0, Math.floor(amount));
    const current = this.getSurfboardStock();
    const next = Math.min(MAX_SURFBOARD_STOCK, current + safeAdd);
    if (next !== current) {
      this.state.surfboardStock = next;
      this.saveState();
      this.notify();
    }
    return next;
  }

  consumeSurfboard(): boolean {
    const current = this.getSurfboardStock();
    if (current <= 0) return false;
    this.state.surfboardStock = current - 1;
    this.saveState();
    this.notify();
    return true;
  }

  resetSave(): void {
    this.state = createDefaultSaveData();
    this.replays = [];
    const storage = this.getStorage();
    if (storage) {
      try {
        storage.removeItem(SAVE_STORAGE_KEY);
        storage.removeItem(REPLAY_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    this.saveState();
    this.notify();
  }
}

export const gameStore = new GameStore();
