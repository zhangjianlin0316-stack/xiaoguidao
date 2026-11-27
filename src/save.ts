import {
  clampForest,
  clampValley,
  freshForest,
  freshValley,
  type ForestPuzzle,
  type ValleyPuzzle,
} from './puzzles';

export type Host = 'child' | 'parent';
export type Scaffold = 'low' | 'mid' | 'high';
export type SceneId = 'title' | 'camp' | 'valley' | 'forest';
export type ChapterStatus = 'available' | 'active' | 'complete';

export interface Settings {
  music: number;
  sfx: number;
  scaffold: Scaffold;
  restMin: 0 | 15 | 30;
  reduceMotion: boolean;
  muted: boolean;
}

export interface Chapter {
  status: ChapterStatus;
  clues: string[];
  trials: string[];
  tries: number;
  lastKind: string | null;
}

export interface SaveData {
  v: 1;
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
}

const KEY = 'xiaogui.save.v1';
const BAK = 'xiaogui.save.v1.bak';

export function defaultSettings(): Settings {
  return { music: 0.72, sfx: 0.85, scaffold: 'mid', restMin: 0, reduceMotion: false, muted: false };
}

function chapter(): Chapter {
  return { status: 'available', clues: [], trials: [], tries: 0, lastKind: null };
}

export function freshSave(settings: Settings = defaultSettings()): SaveData {
  return {
    v: 1,
    scene: 'title',
    host: 'child',
    metParent: false,
    hasPlayed: false,
    settings: { ...settings },
    valley: { ...chapter(), puzzle: freshValley() },
    forest: { ...chapter(), puzzle: freshForest() },
    said: [],
    sawValleyCoach: false,
    sawForestCoach: false,
    sawPanHint: false,
  };
}

export function resumeLabel(s: SaveData): string {
  if (s.scene === 'valley') return '河谷 · 果车过桥';
  if (s.scene === 'forest') return '森林 · 萤火引路';
  if (s.valley.status === 'complete' && s.forest.status === 'complete') return '营地 · 两处都走完了';
  if (s.valley.status === 'active') return '营地 · 果车过桥还没送完';
  if (s.forest.status === 'active') return '营地 · 萤火引路还没走完';
  return '营地';
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return (h >>> 0).toString(16);
}

function isScene(v: unknown): v is SceneId {
  return v === 'title' || v === 'camp' || v === 'valley' || v === 'forest';
}

export interface LoadResult {
  save: SaveData;
  note: string | null;
  memoryOnly: boolean;
}

export function loadSave(): LoadResult {
  try {
    const parsed = readKey(KEY);
    if (!parsed) return { save: freshSave(), note: null, memoryOnly: false };
    return { save: parsed.save, note: parsed.repaired ? '有一份进度不太完整，已经帮你补好了。' : null, memoryOnly: false };
  } catch {
    try {
      const bak = readKey(BAK);
      if (bak) {
        return { save: bak.save, note: '刚才的存档读乱了，已回到上一份「上次在这里」。', memoryOnly: false };
      }
    } catch {
      /* fall through */
    }
    return { save: freshSave(), note: '存档读不出来，从营地重新开始。这台设备上的新进度仍会试着记住。', memoryOnly: false };
  }
}

function readKey(key: string): { save: SaveData; repaired: boolean } | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const wrapped = JSON.parse(raw) as { sum?: string; raw?: string };
  if (!wrapped || typeof wrapped.raw !== 'string' || wrapped.sum !== hash(wrapped.raw)) {
    throw new Error('checksum');
  }
  const data = JSON.parse(wrapped.raw) as Partial<SaveData>;
  return normalize(data);
}

function normalize(data: Partial<SaveData>): { save: SaveData; repaired: boolean } {
  if (data.v !== 1) throw new Error('version');
  const base = freshSave();
  let repaired = false;
  const settings = normalizeSettings(data.settings, base.settings);
  const valleyPuzzle = safeValley(data.valley?.puzzle);
  const forestPuzzle = safeForest(data.forest?.puzzle);
  if (!data.valley?.puzzle || valleyPuzzle !== data.valley.puzzle) {
    /* repaired flag if puzzle was replaced */
  }
  const valley = normalizeChapter(data.valley, valleyPuzzle);
  const forest = normalizeChapter(data.forest, forestPuzzle);
  if (!samePuzzle(valley.puzzle, data.valley?.puzzle)) repaired = true;
  if (!sameForest(forest.puzzle, data.forest?.puzzle)) repaired = true;
  const scene = isScene(data.scene) ? data.scene : 'camp';
  if (!isScene(data.scene)) repaired = true;
  const save: SaveData = {
    v: 1,
    scene,
    host: data.host === 'parent' ? 'parent' : 'child',
    metParent: !!data.metParent,
    hasPlayed: !!data.hasPlayed,
    settings,
    valley,
    forest,
    said: Array.isArray(data.said) ? data.said.filter((x) => typeof x === 'string').slice(-40) : [],
    sawValleyCoach: !!data.sawValleyCoach,
    sawForestCoach: !!data.sawForestCoach,
    sawPanHint: !!data.sawPanHint,
  };
  return { save, repaired };
}

function normalizeSettings(input: Settings | undefined, fallback: Settings): Settings {
  if (!input) return fallback;
  const rest = input.restMin === 15 || input.restMin === 30 ? input.restMin : 0;
  const scaffold = input.scaffold === 'low' || input.scaffold === 'high' ? input.scaffold : 'mid';
  return {
    music: clamp01(input.music, fallback.music),
    sfx: clamp01(input.sfx, fallback.sfx),
    scaffold,
    restMin: rest,
    reduceMotion: !!input.reduceMotion,
    muted: !!input.muted,
  };
}

function clamp01(n: number, fallback: number): number {
  if (!Number.isFinite(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

function normalizeChapter<T>(input: (Chapter & { puzzle?: T }) | undefined, puzzle: T): Chapter & { puzzle: T } {
  const clues = Array.isArray(input?.clues) ? input.clues.filter((c) => typeof c === 'string').slice(0, 24) : [];
  const trials = Array.isArray(input?.trials) ? input.trials.filter((c) => typeof c === 'string').slice(0, 8) : [];
  const status: ChapterStatus =
    input?.status === 'active' || input?.status === 'complete' ? input.status : 'available';
  return {
    status,
    clues,
    trials,
    tries: Number.isFinite(input?.tries) ? Math.max(0, Math.floor(input!.tries)) : 0,
    lastKind: typeof input?.lastKind === 'string' ? input.lastKind : null,
    puzzle,
  };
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

function samePuzzle(a: ValleyPuzzle, b: ValleyPuzzle | undefined): boolean {
  if (!b) return false;
  return a.gap === b.gap && a.support === !!b.support && a.cart === b.cart && a.left === b.left && a.right === b.right;
}

function sameForest(a: ForestPuzzle, b: ForestPuzzle | undefined): boolean {
  if (!b || !b.stones) return false;
  return (
    a.flowers === b.flowers &&
    a.mushrooms === b.mushrooms &&
    a.screen === !!b.screen &&
    a.logMoved === !!b.logMoved &&
    a.stones[0] === b.stones[0] &&
    a.stones[1] === b.stones[1] &&
    a.stones[2] === b.stones[2]
  );
}

export function writeSave(save: SaveData): { ok: true } | { ok: false } {
  try {
    const raw = JSON.stringify(save);
    const wrapped = JSON.stringify({ sum: hash(raw), raw });
    const prev = localStorage.getItem(KEY);
    if (prev) localStorage.setItem(BAK, prev);
    localStorage.setItem(KEY, wrapped);
    return { ok: true };
  } catch {
    return { ok: false };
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
