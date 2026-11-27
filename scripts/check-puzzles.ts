import {
  forestTrial,
  freshForest,
  freshValley,
  loadOne,
  placeOnStone,
  setGap,
  setSupport,
  unloadOne,
  valleyTrial,
} from '../src/puzzles.ts';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

const full = setSupport(setGap(freshValley(), 'long'), true);
const win = valleyTrial({ ...full, cart: 3, left: 0, right: 0 });
assert(win.done && win.kind === 'crossed', 'long plank + stone + 3 baskets should cross');

const heavy = valleyTrial(setGap(freshValley(), 'long'));
assert(heavy.kind === 'bend' && heavy.where === 'crack' && heavy.next.left === 3 && heavy.next.cart === 0, 'unsupported full cart bends');

const light = unloadOne(unloadOne(setGap(freshValley(), 'long')));
assert(light.cart === 1 && light.left === 2, 'two unloads');
const trip = valleyTrial(light);
assert(trip.kind === 'crossed' && trip.next.right === 1 && !trip.done, 'one basket crosses');

const logHeavy = valleyTrial({ ...setSupport(setGap(freshValley(), 'log'), true), cart: 3, left: 0, right: 0 });
assert(logHeavy.kind === 'bend' && logHeavy.where === 'gap', 'log cannot hold 3');
const logOk = valleyTrial({ ...setSupport(setGap(freshValley(), 'log'), true), cart: 2, left: 1, right: 0 });
assert(logOk.kind === 'crossed' && logOk.next.right === 2, 'log holds 2 with support');

assert(valleyTrial(setGap(freshValley(), 'short')).kind === 'short', 'short plank fails span');
assert(valleyTrial(freshValley()).kind === 'gap', 'missing plank fails');

const empty = valleyTrial({ ...setGap(freshValley(), 'long'), cart: 0, left: 3, right: 0 });
assert(empty.kind === 'crossed' && empty.delivered === 0 && empty.next.left === 3, 'empty cart crosses and fruit stays');

let forest = freshForest();
forest = placeOnStone(forest, 0, 'flower');
forest = placeOnStone(forest, 1, 'flower');
forest = placeOnStone(forest, 2, 'flower');
assert(forestTrial(forest).kind === 'wind', 'flowers without wind break blow out');
assert(forestTrial({ ...forest, screen: true }).ok, 'reed screen lets the path light');
assert(forestTrial({ ...forest, logMoved: true }).ok, 'moving the log also calms the wind');

let dim = freshForest();
dim = placeOnStone(dim, 0, 'mushroom');
dim = placeOnStone(dim, 1, 'flower');
dim = placeOnStone(dim, 2, 'flower');
dim = { ...dim, screen: true };
assert(forestTrial(dim).kind === 'dim', 'mushroom is too dim');

const back = placeOnStone(forest, 0, 'flower');
assert(back.stones[0] === null && back.flowers === 1, 'placing the same flower picks it up');

const reloaded = loadOne({ gap: 'long', support: false, cart: 0, left: 2, right: 1 });
assert(reloaded.cart === 1 && reloaded.left === 1 && reloaded.right === 1, 'load one basket');

console.log('puzzle checks ok');
