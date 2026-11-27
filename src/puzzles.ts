export type BoxPlace = 'cart' | 'bank' | 'dock';

export interface ValleyPuzzle {
  cart: number;
  bank: number;
  dock: number;
  byBridge: number;
  byFerry: number;
  evidence: string[];
  /** 桥还能送过去的最多箱数。默认 2：三箱会沉，两箱会沉一点但仍过去。 */
  capacity: 1 | 2 | 3;
  ferryOpen: boolean;
}

export type BridgeKind = 'empty' | 'steady' | 'dip' | 'sink';

export interface BridgeTrial {
  kind: BridgeKind;
  delivered: number;
  done: boolean;
  note: string;
  next: ValleyPuzzle;
}

export interface FerryTrial {
  ok: boolean;
  delivered: number;
  done: boolean;
  note: string;
  next: ValleyPuzzle;
}

export type WindKind = 'breeze' | 'still';

export interface ForestPuzzle {
  wind: WindKind;
  windowOpen: boolean;
  signFixed: boolean;
  fanOn: boolean;
  sawBranch: boolean;
  sawSign: boolean;
  evidence: string[];
  /** 研究编码，不作为通关条件。 */
  distinguished: boolean;
  recreated: boolean;
  changedFactor: boolean;
  failedOnce: boolean;
}

export function freshValley(): ValleyPuzzle {
  return {
    cart: 3,
    bank: 0,
    dock: 0,
    byBridge: 0,
    byFerry: 0,
    evidence: [],
    capacity: 2,
    ferryOpen: true,
  };
}

export function freshForest(wind: WindKind = 'breeze'): ForestPuzzle {
  return {
    wind,
    windowOpen: false,
    signFixed: false,
    fanOn: false,
    sawBranch: false,
    sawSign: false,
    evidence: [],
    distinguished: false,
    recreated: false,
    changedFactor: false,
    failedOnce: false,
  };
}

export function valleyTotal(p: ValleyPuzzle): number {
  return p.cart + p.bank + p.dock + p.byBridge + p.byFerry;
}

export function delivered(p: ValleyPuzzle): number {
  return p.byBridge + p.byFerry;
}

export function valleyDone(p: ValleyPuzzle): boolean {
  return delivered(p) >= 3;
}

function box(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(3, Math.floor(n));
}

export function clampValley(p: ValleyPuzzle): ValleyPuzzle {
  const capacity = p.capacity === 1 || p.capacity === 3 ? p.capacity : 2;
  const next: ValleyPuzzle = {
    cart: box(p.cart),
    bank: box(p.bank),
    dock: box(p.dock),
    byBridge: box(p.byBridge),
    byFerry: box(p.byFerry),
    evidence: Array.isArray(p.evidence) ? p.evidence.filter((x) => typeof x === 'string') : [],
    capacity,
    ferryOpen: p.ferryOpen !== false,
  };
  if (valleyTotal(next) !== 3) return { ...freshValley(), capacity, ferryOpen: next.ferryOpen };
  if (!next.ferryOpen) {
    next.bank += next.dock;
    next.dock = 0;
  }
  return next;
}

export function judgeBridge(boxes: number, capacity: number): BridgeKind {
  if (boxes <= 0) return 'empty';
  if (boxes > capacity) return 'sink';
  if (boxes === capacity && capacity < 3) return 'dip';
  return 'steady';
}

export function trialBridge(p: ValleyPuzzle): BridgeTrial {
  const cur = clampValley(p);
  const kind = judgeBridge(cur.cart, cur.capacity);
  if (kind === 'sink') {
    const heavy = cur.cart >= 3 ? '三箱一起' : `${cur.cart} 箱一起`;
    return {
      kind,
      delivered: 0,
      done: valleyDone(cur),
      note: `${heavy}，桥板沉下去，车退回了岸边。箱子还在车上。`,
      next: cur,
    };
  }
  if (kind === 'empty') {
    return {
      kind,
      delivered: 0,
      done: false,
      note: '空车过去了，桥几乎没动。果子还在这边。',
      next: cur,
    };
  }
  const next = clampValley({ ...cur, byBridge: cur.byBridge + cur.cart, cart: 0 });
  const done = valleyDone(next);
  const dip = kind === 'dip' ? '桥板沉了一点，车还是过去了。' : '车稳稳过去了。';
  const note = done ? `${dip}三箱果子都到了对岸。` : `${dip}这趟送过去 ${cur.cart} 箱，还剩 ${3 - delivered(next)} 箱。`;
  return { kind, delivered: cur.cart, done, note, next };
}

export function launchFerry(p: ValleyPuzzle): FerryTrial {
  const cur = clampValley(p);
  if (!cur.ferryOpen) {
    return { ok: false, delivered: 0, done: valleyDone(cur), note: '渡船今天歇着，鹭鸶说要等明天。', next: cur };
  }
  if (cur.dock <= 0) {
    return { ok: false, delivered: 0, done: false, note: '渡口还没有箱子。可以先把箱子放到船上。', next: cur };
  }
  const n = cur.dock;
  const next = clampValley({ ...cur, dock: 0, byFerry: cur.byFerry + n });
  const done = valleyDone(next);
  return {
    ok: true,
    delivered: n,
    done,
    note: done ? `船把 ${n} 箱送到了对岸。三箱都到了。` : `船把 ${n} 箱送到了对岸。还剩 ${3 - delivered(next)} 箱。`,
    next,
  };
}

export function moveBox(p: ValleyPuzzle, from: BoxPlace, to: BoxPlace): ValleyPuzzle | null {
  if (from === to) return clampValley(p);
  const cur = clampValley(p);
  if (cur[from] <= 0) return null;
  if ((from === 'dock' || to === 'dock') && !cur.ferryOpen) return null;
  const next = { ...cur, [from]: cur[from] - 1, [to]: cur[to] + 1 };
  return clampValley(next);
}

export function addEvidence(p: ValleyPuzzle, id: string): ValleyPuzzle {
  if (p.evidence.includes(id)) return p;
  return { ...p, evidence: [...p.evidence, id] };
}

export function clearEvidence(p: ValleyPuzzle): ValleyPuzzle {
  return { ...p, evidence: [] };
}

export function isKnocking(p: ForestPuzzle): boolean {
  const air = p.wind === 'breeze' || p.fanOn;
  return air && !p.signFixed;
}

export function forestDone(p: ForestPuzzle): boolean {
  return p.windowOpen && p.signFixed && !isKnocking(p);
}

export function clampForest(p: ForestPuzzle): ForestPuzzle {
  const wind = p.wind === 'still' ? 'still' : 'breeze';
  return {
    wind,
    windowOpen: !!p.windowOpen,
    signFixed: !!p.signFixed,
    fanOn: !!p.fanOn,
    sawBranch: !!p.sawBranch,
    sawSign: !!p.sawSign,
    evidence: Array.isArray(p.evidence) ? p.evidence.filter((x) => typeof x === 'string') : [],
    distinguished: !!p.distinguished,
    recreated: !!p.recreated,
    changedFactor: !!p.changedFactor,
    failedOnce: !!p.failedOnce,
  };
}

export function toggleWindow(p: ForestPuzzle): ForestPuzzle {
  const cur = clampForest(p);
  const open = !cur.windowOpen;
  let failedOnce = cur.failedOnce;
  if (open && isKnocking({ ...cur, windowOpen: true })) failedOnce = true;
  if (!open && isKnocking(cur)) failedOnce = true;
  return { ...cur, windowOpen: open, failedOnce };
}

export function lookBranch(p: ForestPuzzle): { next: ForestPuzzle; note: string } {
  const cur = clampForest(p);
  return {
    next: { ...cur, sawBranch: true },
    note: '树枝在风里晃，离窗还有一掌远，碰不到窗。',
  };
}

export function lookSign(p: ForestPuzzle): { next: ForestPuzzle; note: string } {
  const cur = clampForest(p);
  const knocking = isKnocking(cur);
  const note = cur.signFixed
    ? '木牌已经固定住，不再碰窗。'
    : knocking
      ? '松动的木牌一下一下碰到窗框，和那声「嗒」是一起的。'
      : '木牌是松的。现在没有风推它，所以它安静地挂着。';
  return { next: { ...cur, sawSign: true }, note };
}

export function fastenSign(p: ForestPuzzle, fixed: boolean): ForestPuzzle {
  const cur = clampForest(p);
  let changedFactor = cur.changedFactor;
  if (fixed && cur.failedOnce) changedFactor = true;
  return { ...cur, signFixed: fixed, changedFactor };
}

export function toggleFan(p: ForestPuzzle): ForestPuzzle {
  const cur = clampForest(p);
  const fanOn = !cur.fanOn;
  const next = { ...cur, fanOn };
  const recreated = cur.recreated || (fanOn && !cur.signFixed && isKnocking(next));
  const failedOnce = cur.failedOnce || (fanOn && isKnocking(next) && cur.signFixed === false && cur.sawSign);
  return { ...next, recreated, failedOnce };
}

export function hearSquirrel(p: ForestPuzzle): ForestPuzzle {
  return markForest(p, ['squirrel-heard', 'squirrel-guess']);
}

export function hearKeeper(p: ForestPuzzle): ForestPuzzle {
  return markForest(p, ['keeper-saw-sign']);
}

function markForest(p: ForestPuzzle, ids: string[]): ForestPuzzle {
  const cur = clampForest(p);
  const evidence = [...cur.evidence];
  for (const id of ids) if (!evidence.includes(id)) evidence.push(id);
  const distinguished =
    cur.distinguished ||
    (evidence.includes('squirrel-guess') && (evidence.includes('keeper-saw-sign') || cur.sawSign || cur.sawBranch));
  return { ...cur, evidence, distinguished };
}

const LEAKS: Array<{ phrase: string; fact: string }> = [
  { phrase: '车斗是空的', fact: 'heron-empty' },
  { phrase: '车上没有箱子', fact: 'heron-empty' },
  { phrase: '木牌碰到', fact: 'saw-sign' },
  { phrase: '固定木牌', fact: 'sign-cause' },
  { phrase: '是木牌在敲', fact: 'sign-cause' },
];

export function leaksUnknownFact(text: string, known: string[]): boolean {
  return LEAKS.some((item) => text.includes(item.phrase) && !known.includes(item.fact));
}

export function noteObservation(p: ForestPuzzle): ForestPuzzle {
  const cur = clampForest(p);
  const distinguished =
    cur.distinguished ||
    (cur.evidence.includes('squirrel-guess') && (cur.sawSign || cur.sawBranch || cur.evidence.includes('keeper-saw-sign')));
  return { ...cur, distinguished };
}
