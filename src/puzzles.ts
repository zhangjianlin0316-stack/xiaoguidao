export type GapPiece = 'long' | 'short' | 'log' | null;
export type Sock = 'flower' | 'mushroom' | null;

export interface ValleyPuzzle {
  gap: GapPiece;
  support: boolean;
  cart: number;
  left: number;
  right: number;
}

export type ValleyKind = 'empty' | 'gap' | 'short' | 'bend' | 'crossed';

export interface ValleyTrial {
  kind: ValleyKind;
  where: 'crack' | 'gap' | null;
  delivered: number;
  done: boolean;
  note: string;
  next: ValleyPuzzle;
}

export interface ForestPuzzle {
  stones: [Sock, Sock, Sock];
  screen: boolean;
  logMoved: boolean;
  flowers: number;
  mushrooms: number;
}

export type ForestKind = 'wind' | 'dim' | 'dark' | 'win';

export interface ForestTrial {
  ok: boolean;
  lights: [number, number, number];
  failAt: number | null;
  kind: ForestKind;
  note: string;
}

export function freshValley(): ValleyPuzzle {
  return { gap: null, support: false, cart: 3, left: 0, right: 0 };
}

export function freshForest(): ForestPuzzle {
  return {
    stones: [null, null, null],
    screen: false,
    logMoved: false,
    flowers: 3,
    mushrooms: 2,
  };
}

export function valleySum(p: ValleyPuzzle): number {
  return p.cart + p.left + p.right;
}

export function clampValley(p: ValleyPuzzle): ValleyPuzzle {
  const cart = clamp(p.cart);
  const left = clamp(p.left);
  const right = clamp(p.right);
  const sum = cart + left + right;
  if (sum === 3) return { ...p, cart, left, right };
  return freshValley();
}

function clamp(n: number): number {
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(3, Math.floor(n));
}

export function failWhere(p: ValleyPuzzle): 'crack' | 'gap' | null {
  if (!p.gap || p.gap === 'short') return 'gap';
  const crack = p.support ? 3 : 1;
  const gapS = p.gap === 'long' ? 3 : 2;
  if (p.cart > crack) return 'crack';
  if (p.cart > gapS) return 'gap';
  return null;
}

export function valleyTrial(p: ValleyPuzzle): ValleyTrial {
  const cur = clampValley(p);
  if (cur.right >= 3) {
    return {
      kind: 'crossed',
      where: null,
      delivered: 0,
      done: true,
      note: '果子已经都在对岸了。',
      next: { ...cur, cart: 0, left: 0, right: 3 },
    };
  }
  if (cur.cart === 0 && cur.left === 0) {
    return {
      kind: 'empty',
      where: null,
      delivered: 0,
      done: false,
      note: '这边没有要送的果子了。',
      next: cur,
    };
  }
  if (!cur.gap) {
    return {
      kind: 'gap',
      where: 'gap',
      delivered: 0,
      done: false,
      note: '缺口还空着，车轮没处踩，只好退回来。',
      next: cur,
    };
  }
  if (cur.gap === 'short') {
    return {
      kind: 'short',
      where: 'gap',
      delivered: 0,
      done: false,
      note: '短木板没有挨到两边，车轮陷进缺口里，又退了回来。',
      next: cur,
    };
  }
  const where = failWhere(cur);
  if (where) {
    const note =
      where === 'crack'
        ? '裂开的木板撑不住，弯下去了。果子掉进河里，又漂回岸边。'
        : '圆木颠了一下，没有托住这么重的车。果子掉进河里，又漂回岸边。';
    return {
      kind: 'bend',
      where,
      delivered: 0,
      done: false,
      note,
      next: { ...cur, cart: 0, left: cur.left + cur.cart },
    };
  }
  const delivered = cur.cart;
  const right = cur.right + delivered;
  const done = right >= 3;
  let note: string;
  if (delivered === 0) {
    note = '空车慢慢过去了，桥没有出声。果子还在这边岸上。';
  } else if (done) {
    note = cur.gap === 'log' ? '圆木有一点颠，不过果子都到了对岸。' : '车稳稳过了桥，果子都到了对岸。';
  } else {
    note = `这一趟送过去 ${delivered} 筐。对岸现在有 ${right} 筐，这边还剩 ${cur.left} 筐。`;
  }
  return {
    kind: 'crossed',
    where: null,
    delivered,
    done,
    note,
    next: { ...cur, cart: 0, right, left: cur.left },
  };
}

export function setGap(p: ValleyPuzzle, piece: GapPiece): ValleyPuzzle {
  const cur = clampValley(p);
  if (cur.gap === piece) return { ...cur, gap: null };
  return { ...cur, gap: piece };
}

export function setSupport(p: ValleyPuzzle, on: boolean): ValleyPuzzle {
  return { ...clampValley(p), support: on };
}

export function unloadOne(p: ValleyPuzzle): ValleyPuzzle {
  const cur = clampValley(p);
  if (cur.cart <= 0) return cur;
  return { ...cur, cart: cur.cart - 1, left: cur.left + 1 };
}

export function loadOne(p: ValleyPuzzle): ValleyPuzzle {
  const cur = clampValley(p);
  if (cur.left <= 0 || cur.cart >= 3) return cur;
  return { ...cur, cart: cur.cart + 1, left: cur.left - 1 };
}

export function windy(p: ForestPuzzle): boolean {
  return !p.screen && !p.logMoved;
}

export function stoneLight(p: ForestPuzzle, i: number): number {
  const item = p.stones[i];
  if (!item) return 0;
  if (item === 'mushroom') return 1;
  if (i === 0 && windy(p)) return 0;
  return 2;
}

export function forestCounts(p: ForestPuzzle): { flowers: number; mushrooms: number } {
  let flowers = p.flowers;
  let mushrooms = p.mushrooms;
  for (const s of p.stones) {
    if (s === 'flower') flowers += 1;
    if (s === 'mushroom') mushrooms += 1;
  }
  return { flowers, mushrooms };
}

export function clampForest(p: ForestPuzzle): ForestPuzzle {
  const stones = p.stones.map((s) => (s === 'flower' || s === 'mushroom' ? s : null)) as [Sock, Sock, Sock];
  let flowers = Number.isFinite(p.flowers) ? Math.max(0, Math.floor(p.flowers)) : 0;
  let mushrooms = Number.isFinite(p.mushrooms) ? Math.max(0, Math.floor(p.mushrooms)) : 0;
  const counts = forestCounts({ ...p, stones, flowers, mushrooms, screen: !!p.screen, logMoved: !!p.logMoved });
  if (counts.flowers !== 3 || counts.mushrooms !== 2) return freshForest();
  return { stones, screen: !!p.screen, logMoved: !!p.logMoved, flowers, mushrooms };
}

export function forestTrial(p: ForestPuzzle): ForestTrial {
  const cur = clampForest(p);
  const lights: [number, number, number] = [stoneLight(cur, 0), stoneLight(cur, 1), stoneLight(cur, 2)];
  const failAt = lights.findIndex((v) => v < 2);
  if (failAt < 0) {
    return {
      ok: true,
      lights,
      failAt: null,
      kind: 'win',
      note: '三块石头都亮着，小灯跟着萤火走到了月光空地。',
    };
  }
  if (cur.stones[0] === 'flower' && windy(cur) && failAt === 0) {
    return {
      ok: false,
      lights,
      failAt,
      kind: 'wind',
      note: '花上的萤火虫被风吹散了，第一块石头又暗下来。小灯停住了。',
    };
  }
  if (cur.stones[failAt] === 'mushroom') {
    return {
      ok: false,
      lights,
      failAt,
      kind: 'dim',
      note: '蘑菇只有一点点光。小灯走到这里看了看，又退回去了。',
    };
  }
  return {
    ok: false,
    lights,
    failAt,
    kind: 'dark',
    note: '前面还有暗的石头，小灯不敢走进黑影里。',
  };
}

export function placeOnStone(p: ForestPuzzle, index: 0 | 1 | 2, item: Sock): ForestPuzzle {
  const cur = clampForest(p);
  const stones: [Sock, Sock, Sock] = [...cur.stones];
  const prev = stones[index];
  if (prev === item) {
    stones[index] = null;
    return clampForest({
      ...cur,
      stones,
      flowers: cur.flowers + (prev === 'flower' ? 1 : 0),
      mushrooms: cur.mushrooms + (prev === 'mushroom' ? 1 : 0),
    });
  }
  if (item === 'flower' && cur.flowers <= 0) return cur;
  if (item === 'mushroom' && cur.mushrooms <= 0) return cur;
  let flowers = cur.flowers;
  let mushrooms = cur.mushrooms;
  if (prev === 'flower') flowers += 1;
  if (prev === 'mushroom') mushrooms += 1;
  if (item === 'flower') flowers -= 1;
  if (item === 'mushroom') mushrooms -= 1;
  stones[index] = item;
  return clampForest({ ...cur, stones, flowers, mushrooms });
}

export function takeFromStone(p: ForestPuzzle, index: 0 | 1 | 2): ForestPuzzle {
  const cur = clampForest(p);
  if (!cur.stones[index]) return cur;
  return placeOnStone(cur, index, cur.stones[index]);
}
