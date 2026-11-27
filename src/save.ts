import { clampForest, clampValley, freshForest, freshValley, type ForestPuzzle, type ValleyPuzzle } from './puzzles';

export type Host = 'child' | 'parent';
export type Scaffold = 'low' | 'mid' | 'high';
export type SceneId = 'title' | 'camp' | 'valley' | 'forest';
export type ChapterStatus = 'locked' | 'available' | 'active' | 'complete';
export type Backpack = 'leaf' | 'dot' | 'stripe';

export interface Settings {
  music: number;
  sfx: number;
  scaffold: Scaffold;
  restMin: 0 | 15 | 30;
  reduceMotion: boolean;
  muted: boolean;
  backpack: Backpack;
  weiQuiet: boolean;
  /** 家长授权后才允许在线理解。默认关闭。 */
  onlineCompanion: boolean;
  /** 研究用：两章同时开放，方便调换样片顺序。 */
  sampleBoth: boolean;
  introSeen: boolean;
}

export interface SecretSetup {
  active: boolean;
  chapter: 'valley' | 'forest';
  setter: Host;
  capacity: 1 | 2 | 3;
  ferryOpen: boolean;
  wind: 'breeze' | 'still';
  note: string;
}

export interface Chapter {
  status: ChapterStatus;
  trials: string[];
  tries: number;
  lastKind: string | null;
}

export interface SaveData {
  v: 2;
  scene: SceneId;
  host: Host;
  metParent: boolean;
  hasPlayed: boolean;
  settings: Settings;
  valley: Chapter & { puzzle: ValleyPuzzle };
  forest: Chapter & { puzzle: ForestPuzzle };
  said: string[];
  sawValleyCoach: boolean;
  sawForestCoach: boolean;
  sawPanHint: boolean;
  secret: SecretSetup | null;
  lastDiscovery: string | null;
  sharedWithParent: boolean;
}

const KEY = 'xiaogui.save.v2';
const BAK = 'xiaogui.save.v2.bak';
const LOCK = 'xiaogui.lock';

export function defaultSettings(): Settings {
  return {
    music: 0.72,
    sfx: 0.85,
    scaffold: 'mid',
    restMin: 0,
    reduceMotion: false,
    muted: false,
    backpack: 'leaf',
    weiQuiet: false,
    onlineCompanion: false,
    sampleBoth: false,
    introSeen: false,
  };
}

function chapter(status: ChapterStatus): Chapter {
  return { status, trials: [], tries: 0, lastKind: null };
}

export function freshSecret(): SecretSetup {
  return { active: false, chapter: 'valley', setter: 'child', capacity: 2, ferryOpen: true, wind: 'breeze', note: '' };
}

export function freshSave(settings: Settings = defaultSettings()): SaveData {
  return {
    v: 2,
    scene: 'title',
    host: 'child',
    metParent: false,
    hasPlayed: false,
    settings: { ...settings },
    valley: { ...chapter('available'), puzzle: freshValley() },
    forest: { ...chapter(settings.sampleBoth ? 'available' : 'locked'), puzzle: freshForest('breeze') },
    said: [],
    sawValleyCoach: false,
    sawForestCoach: false,
    sawPanHint: false,
    secret: null,
    lastDiscovery: null,
    sharedWithParent: false,
  };
}

export function resumeLabel(s: SaveData): string {
  if (s.scene === 'valley') return '河谷 · 果车过桥';
  if (s.scene === 'forest') return '森林 · 夜里的敲窗声';
  if (s.valley.status === 'complete' && s.forest.status === 'complete') return '营地 · 两处都走完了';
  if (s.valley.status === 'active') return '营地 · 果车过桥还没送完';
  if (s.forest.status === 'active') return '营地 · 敲窗声还没查完';
  return '营地';
}

export function forestUnlocked(s: SaveData): boolean {
  return s.settings.sampleBoth || s.valley.status === 'complete' || s.forest.status === 'active' || s.forest.status === 'complete';
}

function hash(str: string): string {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
  return (h >>> 0).toString(16);
}

export interface LoadResult {
  save: SaveData;
  note: string | null;
  memoryOnly: boolean;
}

export function loadSave(): LoadResult {
  try {
    const parsed = readKey(KEY);
    if (parsed) return { save: parsed.save, note: parsed.note, memoryOnly: false };
  } catch {
    try {
      const bak = readKey(BAK);
      if (bak) return { save: bak.save, note: '刚才的存档读乱了，已回到上一份「上次在这里」。', memoryOnly: false };
    } catch {
      /* fall through */
    }
  }
  const migrated = migrateOld();
  if (migrated) return migrated;
  return { save: freshSave(), note: null, memoryOnly: false };
}

function readKey(key: string): { save: SaveData; note: string | null } | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const wrapped = JSON.parse(raw) as { sum?: string; raw?: string };
  if (!wrapped || typeof wrapped.raw !== 'string' || wrapped.sum !== hash(wrapped.raw)) throw new Error('checksum');
  const data = JSON.parse(wrapped.raw) as Partial<SaveData>;
  if (data.v !== 2) throw new Error('version');
  return { save: normalize(data), note: null };
}

function migrateOld(): LoadResult | null {
  try {
    const old = localStorage.getItem('xiaogui.save.v1');
    if (!old) return null;
    const settings = defaultSettings();
    return {
      save: freshSave(settings),
      note: '样片规则更新了，旧进度已收起，从营地重新开始。家长设置恢复为默认。',
      memoryOnly: false,
    };
  } catch {
    return null;
  }
}

function normalize(data: Partial<SaveData>): SaveData {
  const settings = normalizeSettings(data.settings);
  const base = freshSave(settings);
  const valleyPuzzle = safeValley(data.valley?.puzzle);
  const forestPuzzle = safeForest(data.forest?.puzzle);
  const valleyStatus = statusOf(data.valley?.status, 'available');
  const forestStatus = statusOf(data.forest?.status, 'locked');
  const forestOpen =
    settings.sampleBoth || valleyStatus === 'complete' || forestStatus === 'active' || forestStatus === 'complete';
  return {
    ...base,
    scene: data.scene === 'valley' || data.scene === 'forest' || data.scene === 'camp' ? data.scene : 'camp',
    host: data.host === 'parent' ? 'parent' : 'child',
    metParent: !!data.metParent,
    hasPlayed: data.hasPlayed !== false,
    valley: {
      status: valleyStatus,
      trials: strings(data.valley?.trials),
      tries: num(data.valley?.tries),
      lastKind: data.valley?.lastKind ?? null,
      puzzle: valleyPuzzle,
    },
    forest: {
      status: forestOpen ? (forestStatus === 'locked' ? 'available' : forestStatus) : 'locked',
      trials: strings(data.forest?.trials),
      tries: num(data.forest?.tries),
      lastKind: data.forest?.lastKind ?? null,
      puzzle: forestPuzzle,
    },
    said: strings(data.said).slice(-40),
    sawValleyCoach: !!data.sawValleyCoach,
    sawForestCoach: !!data.sawForestCoach,
    sawPanHint: !!data.sawPanHint,
    secret: normalizeSecret(data.secret),
    lastDiscovery: typeof data.lastDiscovery === 'string' ? data.lastDiscovery : null,
    sharedWithParent: !!data.sharedWithParent,
  };
}

function normalizeSettings(input: Partial<Settings> | undefined): Settings {
  const d = defaultSettings();
  if (!input) return d;
  const rest = input.restMin === 15 || input.restMin === 30 ? input.restMin : 0;
  const scaffold = input.scaffold === 'low' || input.scaffold === 'high' ? input.scaffold : 'mid';
  const backpack = input.backpack === 'dot' || input.backpack === 'stripe' ? input.backpack : 'leaf';
  return {
    music: clamp01(input.music, d.music),
    sfx: clamp01(input.sfx, d.sfx),
    scaffold,
    restMin: rest,
    reduceMotion: !!input.reduceMotion,
    muted: !!input.muted,
    backpack,
    weiQuiet: !!input.weiQuiet,
    onlineCompanion: !!input.onlineCompanion,
    sampleBoth: !!input.sampleBoth,
    introSeen: !!input.introSeen,
  };
}

function normalizeSecret(input: SecretSetup | null | undefined): SecretSetup | null {
  if (!input || !input.active) return null;
  return {
    active: true,
    chapter: input.chapter === 'forest' ? 'forest' : 'valley',
    setter: input.setter === 'parent' ? 'parent' : 'child',
    capacity: input.capacity === 1 || input.capacity === 3 ? input.capacity : 2,
    ferryOpen: input.ferryOpen !== false,
    wind: input.wind === 'still' ? 'still' : 'breeze',
    note: typeof input.note === 'string' ? input.note.slice(0, 40) : '',
  };
}

function statusOf(v: unknown, fallback: ChapterStatus): ChapterStatus {
  return v === 'locked' || v === 'available' || v === 'active' || v === 'complete' ? v : fallback;
}

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 12) : [];
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

function clamp01(n: unknown, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

function safeValley(p: ValleyPuzzle | undefined): ValleyPuzzle {
  if (!p) return freshValley();
  try {
    return clampValley(p);
  } catch {
    return freshValley();
  }
}

function safeForest(p: ForestPuzzle | undefined): ForestPuzzle {
  if (!p) return freshForest();
  try {
    return clampForest(p);
  } catch {
    return freshForest();
  }
}

export const tabId = (() => {
  try {
    const existing = sessionStorage.getItem('xiaogui.tab');
    if (existing) return existing;
    const id = Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem('xiaogui.tab', id);
    return id;
  } catch {
    return 'solo';
  }
})();

export function otherTabHoldsLock(): boolean {
  try {
    const raw = localStorage.getItem(LOCK);
    if (!raw) return false;
    const lock = JSON.parse(raw) as { tab?: string; t?: number };
    return !!lock.tab && lock.tab !== tabId && Date.now() - (lock.t ?? 0) < 4500;
  } catch {
    return false;
  }
}

export function claimLock(): void {
  try {
    localStorage.setItem(LOCK, JSON.stringify({ tab: tabId, t: Date.now() }));
  } catch {
    /* ignore */
  }
}

export function writeSave(save: SaveData): { ok: true } | { ok: false; reason: 'storage' | 'lock' } {
  if (otherTabHoldsLock()) return { ok: false, reason: 'lock' };
  try {
    claimLock();
    const raw = JSON.stringify(save);
    const wrapped = JSON.stringify({ sum: hash(raw), raw });
    const prev = localStorage.getItem(KEY);
    if (prev) localStorage.setItem(BAK, prev);
    localStorage.setItem(KEY, wrapped);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'storage' };
  }
}

export function clearSave(settings: Settings): SaveData {
  const next = freshSave(settings);
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(BAK);
  } catch {
    /* ignore */
  }
  return next;
}

/** 不含语音、姓名和出题人私话。 */
export function exportProgress(save: SaveData): string {
  return JSON.stringify(
    {
      game: 'xiaoguidao',
      scene: save.scene,
      valley: save.valley.status,
      forest: save.forest.status,
      backpack: save.settings.backpack,
      hint: save.settings.scaffold,
      boxes: {
        cart: save.valley.puzzle.cart,
        bank: save.valley.puzzle.bank,
        dock: save.valley.puzzle.dock,
        byBridge: save.valley.puzzle.byBridge,
        byFerry: save.valley.puzzle.byFerry,
      },
      evidenceIds: save.valley.puzzle.evidence,
      forestFlags: {
        windowOpen: save.forest.puzzle.windowOpen,
        signFixed: save.forest.puzzle.signFixed,
        wind: save.forest.puzzle.wind,
      },
    },
    null,
    2,
  );
}
