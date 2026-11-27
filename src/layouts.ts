export const SW = 1600;
export const SH = 900;

export const valley = {
  surfaceY: 520,
  plankY: 520,
  plankH: 26,
  posts: [430, 610, 790, 970, 1150],
  segs: [
    { id: 0, x: 430, w: 180, kind: 'solid' as const },
    { id: 1, x: 610, w: 180, kind: 'crack' as const },
    { id: 2, x: 790, w: 180, kind: 'gap' as const },
    { id: 3, x: 970, w: 180, kind: 'solid' as const },
  ],
  waterTop: 568,
  cartX: 300,
  stallX: 1330,
  heroX: 118,
  parentX: 198,
  weiX: 48,
  weiY: 392,
  signX: 84,
  signY: 418,
  leftPileX: 392,
  rightPileX: 1264,
};

export const forest = {
  pathY: 548,
  stones: [
    { i: 0 as const, x: 430 },
    { i: 1 as const, x: 800 },
    { i: 2 as const, x: 1170 },
  ],
  lampX: 250,
  heroX: 520,
  heroY: 760,
  parentX: 430,
  weiX: 70,
  weiY: 560,
  screenX: 300,
  screenY: 430,
  logX: 210,
  logY: 650,
  clearX: 1460,
};
