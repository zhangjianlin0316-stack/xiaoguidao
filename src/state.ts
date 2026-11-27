import { abortCompanion, type GameEvent } from './companion';
import {
  claimLock,
  clearSave,
  freshSave,
  loadSave,
  otherTabHoldsLock,
  resumeLabel,
  writeSave,
  type SaveData,
  type SceneId,
} from './save';

export interface Runtime {
  save: SaveData;
  memoryOnly: boolean;
  recoveryNote: string | null;
  crashNote: string | null;
  events: GameEvent[];
  pendingPraise: 'valley' | 'forest' | null;
  sessionStartedAt: number;
  tabBlocked: boolean;
  lastLine: string | null;
}

function boot(): Runtime {
  const loaded = loadSave();
  let crashNote: string | null = null;
  try {
    if (sessionStorage.getItem('xiaogui.crash') === '1') {
      crashNote = '上次页面意外关掉了，已从记下的地方打开。';
      sessionStorage.removeItem('xiaogui.crash');
    }
  } catch {
    /* ignore */
  }
  let sessionStartedAt = Date.now();
  try {
    const existing = sessionStorage.getItem('xiaogui.sessionAt');
    if (existing) sessionStartedAt = Number(existing) || Date.now();
    else sessionStorage.setItem('xiaogui.sessionAt', String(sessionStartedAt));
  } catch {
    /* ignore */
  }
  return {
    save: loaded.save,
    memoryOnly: loaded.memoryOnly,
    recoveryNote: loaded.note,
    crashNote,
    events: [],
    pendingPraise: null,
    sessionStartedAt,
    tabBlocked: false,
    lastLine: null,
  };
}

export const game = boot();

export function persist(): void {
  const wrote = writeSave(game.save);
  if (wrote.ok) game.tabBlocked = false;
  else if (wrote.reason === 'lock') game.tabBlocked = true;
  else game.memoryOnly = true;
}

export function takeoverTab(): void {
  claimLock();
  game.tabBlocked = false;
  persist();
}

export function setScene(scene: SceneId): void {
  if (game.save.scene !== scene) abortCompanion();
  if (scene === 'camp' || scene === 'valley' || scene === 'forest') {
    game.save.scene = scene;
    game.save.hasPlayed = true;
  }
  persist();
}

export function label(): string {
  return resumeLabel(game.save);
}

export function pushEvent(type: string, detail?: string): void {
  game.events.push({ t: Date.now(), type, detail });
  if (game.events.length > 24) game.events.splice(0, game.events.length - 24);
}

export function remember(id: string): void {
  if (!id || game.save.said.includes(id)) return;
  game.save.said.push(id);
  if (game.save.said.length > 40) game.save.said.splice(0, game.save.said.length - 40);
  persist();
}

export function resetProgress(): void {
  const settings = { ...game.save.settings };
  game.save = clearSave(settings);
  game.events = [];
  game.pendingPraise = null;
  persist();
}

export function freshMemory(): SaveData {
  return freshSave(game.save.settings);
}

window.addEventListener('pagehide', () => {
  try {
    persist();
  } catch {
    /* ignore */
  }
});

window.setInterval(() => {
  if (otherTabHoldsLock()) game.tabBlocked = true;
  else if (!game.tabBlocked) claimLock();
}, 2000);

window.addEventListener('error', () => {
  try {
    sessionStorage.setItem('xiaogui.crash', '1');
  } catch {
    /* ignore */
  }
});
