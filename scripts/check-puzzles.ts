import {
  delivered,
  fastenSign,
  forestDone,
  freshForest,
  freshValley,
  isKnocking,
  launchFerry,
  lookBranch,
  lookSign,
  moveBox,
  toggleFan,
  toggleWindow,
  leaksUnknownFact,
  trialBridge,
  valleyTotal,
} from '../src/puzzles.ts';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

const start = freshValley();
assert(valleyTotal(start) === 3 && start.cart === 3, 'three boxes start on the cart');
assert(trialBridge(start).kind === 'sink' && trialBridge(start).next.cart === 3, 'three boxes sink and stay on the cart');

let light = start;
light = moveBox(light, 'cart', 'bank')!;
light = moveBox(light, 'cart', 'bank')!;
assert(light.cart === 1 && light.bank === 2, 'unload to one box');
const one = trialBridge(light);
assert(one.kind === 'steady' && one.next.byBridge === 1 && one.next.cart === 0, 'one box crosses steadily');

let two = freshValley();
two = moveBox(two, 'cart', 'bank')!;
const dipped = trialBridge(two);
assert(dipped.kind === 'dip' && dipped.next.byBridge === 2, 'two boxes dip but cross');
let second = moveBox(dipped.next, 'bank', 'cart')!;
second = trialBridge(second).next;
assert(delivered(second) === 3 && valleyTotal(second) === 3, 'route: 2 then 1 conserves boxes');

let ferry = freshValley();
ferry = moveBox(ferry, 'cart', 'dock')!;
ferry = moveBox(ferry, 'cart', 'dock')!;
ferry = moveBox(ferry, 'cart', 'dock')!;
const shipped = launchFerry(ferry);
assert(shipped.ok && shipped.done && shipped.next.byFerry === 3 && valleyTotal(shipped.next) === 3, 'ferry takes all three');

const closed = launchFerry({ ...freshValley(), ferryOpen: false, dock: 0 });
assert(!closed.ok, 'resting ferry does not sail');

const breeze = freshForest('breeze');
assert(isKnocking(breeze), 'evening wind knocks while the sign is loose');
assert(!isKnocking(fastenSign(breeze, true)), 'fastening the sign stops the knock');
assert(forestDone({ ...fastenSign(breeze, true), windowOpen: true }), 'open window plus fixed sign finishes');
const branch = lookBranch(breeze);
assert(branch.note.includes('碰不到'), 'branch does not touch the window');
const sign = lookSign(breeze);
assert(sign.note.includes('窗框'), 'loose sign hits the frame');

const still = freshForest('still');
assert(!isKnocking(still), 'calm start is quiet');
const fanned = toggleFan(still);
assert(isKnocking(fanned) && fanned.recreated, 'fan recreates the knock');
assert(!isKnocking(toggleFan(fastenSign(fanned, true))), 'fan plus fixed sign stays quiet');
const opened = toggleWindow(breeze);
assert(opened.failedOnce && isKnocking(opened), 'opening the window does not stop the knock');

assert(leaksUnknownFact('车斗是空的', []) === true, 'unseen fact is rejected');
assert(leaksUnknownFact('车斗是空的', ['heron-empty']) === false, 'known fact can be said');

let double = freshValley();
double = moveBox(double, 'cart', 'bank')!;
assert(double.cart === 2 && valleyTotal(double) === 3, 'one unload moves one box');

console.log('puzzle checks ok');
