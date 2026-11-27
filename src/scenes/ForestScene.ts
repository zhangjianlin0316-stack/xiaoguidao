import Phaser from 'phaser';
import { makeRig, type Rig } from '../actors';
import { audio } from '../audio';
import { childHasIdea, companion, type HintOffer, type TalkReason } from '../companion';
import { CLUES } from '../copy';
import { makeFireflies, makeMotes, type Fireflies, type Motes } from '../fx';
import { forest as L, SH, SW } from '../layouts';
import { forestTrial, freshForest, placeOnStone, takeFromStone, windy, type ForestPuzzle, type ForestTrial } from '../puzzles';
import { motion, noteOnce, syncBackdrop, travel, tween } from '../sceneKit';
import { game, persist, pushEvent, remember, setScene } from '../state';
import { nearest, StageView } from '../stage';
import { ui } from '../ui';

type Sel = 'flower' | 'mushroom' | null;

export class ForestScene extends Phaser.Scene {
  private back: Phaser.GameObjects.Image | null = null;
  private stage!: StageView;
  private hero!: Rig;
  private parentRig!: Rig;
  private wei!: Rig;
  private lamp!: Rig;
  private motes!: Motes;
  private flies!: Fireflies;
  private glows: Phaser.GameObjects.Image[] = [];
  private plants: Phaser.GameObjects.Image[] = [];
  private screenSprite!: Phaser.GameObjects.Image;
  private logSprite!: Phaser.GameObjects.Image;
  private rings: Phaser.GameObjects.Image[] = [];
  private selection: Sel = null;
  private busy = false;
  private lastInteract = 0;
  private vignette = false;

  constructor() {
    super('forest');
  }

  create(): void {
    setScene('forest');
    if (game.save.forest.status === 'available') game.save.forest.status = 'active';
    audio.ambient('forest');
    audio.unlock();
    this.cameras.main.setBackgroundColor('#1a2344');
    this.stage = new StageView(this, SW, SH);
    this.stage.root.setDepth(5);
    const board = this.add.image(0, 0, 'board-forest').setOrigin(0, 0);
    this.stage.root.add(board);
    this.glows = L.stones.map((s) =>
      this.add.image(s.x, L.pathY - 20, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xe7ff9a).setScale(1.4).setAlpha(0),
    );
    this.plants = L.stones.map((s) => this.add.image(s.x, L.pathY - 46, 'flower').setScale(0.45).setVisible(false));
    this.screenSprite = this.add.image(L.screenX, L.screenY, 'screen').setScale(0.7).setVisible(false);
    this.logSprite = this.add.image(L.logX, L.logY, 'log-big').setScale(0.8);
    this.rings = L.stones.map((s) => this.add.image(s.x, L.pathY - 10, 'ring').setVisible(false));
    this.stage.root.add([...this.glows, ...this.plants, this.screenSprite, this.logSprite, ...this.rings]);
    this.lamp = makeRig(this, 'lamp', 0.3);
    this.hero = makeRig(this, 'child', 0.34);
    this.parentRig = makeRig(this, 'parent', 0.4);
    this.wei = makeRig(this, 'wei', 0.3);
    this.stage.root.add([this.lamp.root, this.hero.root, this.parentRig.root, this.wei.root]);
    this.lamp.root.setPosition(L.lampX, L.pathY);
    this.flies = makeFireflies(
      this,
      this.stage.root,
      [
        { x: 160, y: 180 },
        { x: 240, y: 240 },
        { x: 900, y: 160 },
        { x: 1400, y: 200 },
        { x: 700, y: 300 },
        { x: 1100, y: 250 },
      ],
    );
    this.motes = makeMotes(this, this.stage.root, true);
    this.layout();
    this.stage.centerOn(800);
    if (!this.vignette) {
      this.cameras.main.postFX?.addVignette(0.5, 0.45, 0.78, 0.28);
      this.vignette = true;
    }
    this.placeActors();
    this.refresh();
    this.stage.onTap = (x, y) => this.onTap(x, y);
    ui.playMode(true);
    ui.setHandlers({
      onTray: (id) => this.onTray(id),
      onTest: () => void this.onTest(),
      onBack: () => travel(this, 'camp', '营地', '回来了'),
      onHost: () => this.onHost(),
      onPan: (dir) => this.stage.nudge(dir * 180),
    });
    this.expose();
    noteOnce();
    this.lastInteract = this.time.now;
    if (!game.save.sawForestCoach) {
      game.save.sawForestCoach = true;
      persist();
      this.time.delayedCall(500, () => this.speak('arrive', '小路有点暗。先看看风、花，还有路边的光。'));
    } else this.speak('arrive', '又回到林子里了。小灯还在等一条亮的路。');
    this.cameras.main.fadeIn(360, 12, 18, 28);
    const idle = this.time.addEvent({ delay: 2500, loop: true, callback: () => this.idle() });
    const key = (ev: KeyboardEvent) => this.onKey(ev);
    window.addEventListener('keydown', key);
    this.scale.on('resize', this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.layout, this);
      window.removeEventListener('keydown', key);
      idle.remove();
      ui.clearHandlers();
      ui.caption(null);
      this.stage.destroy();
      this.flies.destroy();
      this.motes.destroy();
    });
  }

  update(time: number, delta: number): void {
    for (const rig of [this.hero, this.parentRig, this.wei, this.lamp]) rig.update(time);
    this.flies.update(time);
    const wind = windy(this.puzzle()) ? 1.4 : 0.2;
    this.motes.update(delta, wind);
    const lean = windy(this.puzzle()) ? Math.sin(time / 280) * 6 : Math.sin(time / 600) * 1.5;
    if (this.screenSprite.visible) this.screenSprite.setAngle(lean * 0.3);
    this.logSprite.setAngle(this.puzzle().logMoved ? -16 : lean * 0.15);
    const pulse = 0.45 + Math.sin(time / 200) * 0.4;
    this.rings.forEach((r) => r.setAlpha(pulse));
  }

  private layout = (): void => {
    this.back = syncBackdrop(this, 'forest', this.back);
    this.stage.layout(78, 150);
  };

  private puzzle(): ForestPuzzle {
    return game.save.forest.puzzle;
  }

  private onTray(id: string): void {
    if (this.busy || ui.isBlocked()) return;
    this.lastInteract = this.time.now;
    const p = this.puzzle();
    if (id === 'screen') {
      const next = { ...p, screen: !p.screen };
      this.commit(next, next.screen ? 'screen' : 'screen-off');
      return;
    }
    if (id === 'log') {
      const next = { ...p, logMoved: !p.logMoved };
      this.commit(next, next.logMoved ? 'push-log' : 'push-log-back');
      audio.sfx('place');
      return;
    }
    if (id === 'flower' && p.flowers <= 0) return;
    if (id === 'mushroom' && p.mushrooms <= 0) return;
    if (id !== 'flower' && id !== 'mushroom') return;
    this.selection = this.selection === id ? null : id;
    pushEvent('select', id);
    this.refresh();
  }

  private onTap(x: number, y: number): void {
    if (this.busy || ui.isBlocked()) return;
    this.lastInteract = this.time.now;
    const p = this.puzzle();
    const stone = L.stones.findIndex((s) => (x - s.x) ** 2 + (y - (L.pathY - 10)) ** 2 < 70 * 70);
    if (stone >= 0) {
      const index = stone as 0 | 1 | 2;
      if (this.selection) {
        this.commit(placeOnStone(p, index, this.selection), this.selection);
        return;
      }
      if (p.stones[index]) {
        this.commit(takeFromStone(p, index), 'take-stone');
        return;
      }
    }
    const spot = nearest(x, y, [
      { id: 'f-wind', x: 180, y: 360, r: 70 },
      { id: 'f-flower', x: 200, y: 500, r: 50 },
      { id: 'f-mushroom', x: 990, y: 500, r: 46 },
      { id: 'f-log', x: L.logX, y: L.logY, r: 70 },
      { id: 'f-reed', x: L.screenX, y: L.screenY, r: 50 },
      { id: 'f-dark', x: L.stones[1].x, y: L.pathY, r: 40 },
    ]);
    if (spot) {
      if (!game.save.forest.clues.includes(spot.id)) {
        game.save.forest.clues.push(spot.id);
        persist();
      }
      pushEvent('inspect', spot.id);
      this.speak('inspect', CLUES[spot.id] ?? '你看了看这里。');
      return;
    }
    if (y > 640) this.walkHero(Phaser.Math.Clamp(x, 80, 700));
  }

  private commit(next: ForestPuzzle, detail: string): void {
    try {
      game.save.forest.puzzle = next;
    } catch {
      ui.toast('刚才那一下没看清，我们回到试试之前。');
      return;
    }
    this.selection = null;
    persist();
    const kind = detail === 'push-log' || detail === 'push-log-back' ? 'push-log' : detail === 'screen' || detail === 'screen-off' ? 'screen' : 'place';
    pushEvent(kind, detail);
    if (detail === 'flower' || detail === 'mushroom') audio.sfx('spark');
    else audio.sfx('place');
    this.refresh();
    this.speak('action');
  }

  private async onTest(): Promise<void> {
    if (this.busy || ui.isBlocked()) return;
    const p = this.puzzle();
    if (game.save.forest.status === 'complete' && forestTrial(p).ok) {
      game.save.forest.puzzle = freshForest();
      game.save.forest.lastKind = null;
      this.lamp.root.setPosition(L.lampX, L.pathY);
      this.lamp.face(1);
      persist();
      this.refresh();
      this.speak('arrive', '小路又暗了。可以再试一种留住光的办法。');
      return;
    }
    let result: ForestTrial;
    try {
      result = forestTrial(p);
    } catch {
      ui.toast('刚才那一下没看清，我们回到试试之前。');
      return;
    }
    game.save.forest.tries += 1;
    game.save.forest.lastKind = result.kind;
    game.save.forest.trials = [result.note, ...game.save.forest.trials].slice(0, 8);
    if (result.ok) game.save.forest.status = 'complete';
    persist();
    pushEvent(`trial-forest-${result.kind}`, result.kind);
    this.busy = true;
    ui.setTestEnabled(false);
    this.selection = null;
    this.refresh();
    try {
      await this.animate(result);
    } catch {
      ui.toast('刚才那一下没看清，结果已经记下了。');
    }
    if (!this.scene.isActive()) return;
    this.busy = false;
    this.lamp.setWalking(false);
    this.speak('result', result.note);
    if (result.ok) {
      game.pendingPraise = 'forest';
      ui.card({
        kicker: '做到了',
        title: '小路亮起来了',
        body: `${result.note}你试了 ${game.save.forest.tries} 次。`,
        buttons: [
          { label: '回营地', primary: true, testid: 'result-next', onClick: () => travel(this, 'camp', '营地', '萤火引路') },
          { label: '再走一次', onClick: () => { ui.closeCard(); void this.onTest(); } },
        ],
      });
    } else {
      ui.card({
        kicker: '这次看到的',
        title: '小灯停下来了',
        body: result.note,
        buttons: [{ label: '我再改改', primary: true, testid: 'result-next', onClick: () => ui.closeCard() }],
      });
    }
    this.refresh();
  }

  private async animate(result: ForestTrial): Promise<void> {
    if (result.kind === 'wind') {
      const flower = this.plants[0];
      audio.sfx('spark');
      await tween(this, flower, { angle: 18, alpha: 0.4 }, 280);
      this.motes.burst(L.stones[0].x, L.pathY - 40, 0xe7ff9a, 12);
      await tween(this, flower, { angle: 0, alpha: 1 }, 220);
    }
    const stopX = result.failAt === null ? L.clearX : L.stones[result.failAt].x - 30;
    this.lamp.setWalking(true);
    this.lamp.face(1);
    await tween(this, this.lamp.root, { x: stopX }, result.ok ? 1600 : 900);
    this.lamp.setWalking(false);
    if (!result.ok) {
      await this.wait(240);
      this.lamp.face(-1);
      this.lamp.setWalking(true);
      await tween(this, this.lamp.root, { x: L.lampX }, 700);
      this.lamp.setWalking(false);
      this.lamp.face(1);
    } else {
      audio.sfx('success');
      this.motes.burst(L.clearX, L.pathY - 40, 0xfff0b0, 18);
      this.lamp.celebrate();
    }
  }

  private refresh(): void {
    const p = this.puzzle();
    const lights = [0, 1, 2].map((i) => (p.stones[i] === 'flower' && !(i === 0 && windy(p)) ? 2 : p.stones[i] === 'mushroom' ? 1 : 0));
    this.plants.forEach((img, i) => {
      const item = p.stones[i];
      img.setVisible(!!item);
      if (item) img.setTexture(item === 'flower' ? 'flower' : 'mushroom');
      img.setPosition(L.stones[i].x, L.pathY - 48);
    });
    this.glows.forEach((g, i) => g.setAlpha(lights[i] === 2 ? 0.85 : lights[i] === 1 ? 0.28 : 0));
    this.screenSprite.setVisible(p.screen);
    this.logSprite.setPosition(p.logMoved ? L.logX - 40 : L.logX, p.logMoved ? L.logY + 36 : L.logY);
    this.rings.forEach((r, i) => r.setVisible(!!this.selection && !p.stones[i]));
    const lit = lights.filter((n) => n >= 2).length;
    const done = lit === 3;
    ui.setHud(
      '森林 · 萤火引路',
      done ? '小路可以走通了' : '让三块石头都亮起来，小灯才敢走',
      `亮着 ${lit}/3`,
      true,
    );
    ui.setTray(
      [
        { id: 'flower', label: `月见花 ${p.flowers}`, icon: 'flower', selected: this.selection === 'flower', dim: p.flowers <= 0 },
        { id: 'mushroom', label: `蘑菇 ${p.mushrooms}`, icon: 'mushroom', selected: this.selection === 'mushroom', dim: p.mushrooms <= 0 },
        { id: 'screen', label: p.screen ? '收回芦苇屏' : '芦苇屏', icon: 'screen' },
        { id: 'log', label: p.logMoved ? '放回倒木' : '推开倒木', icon: 'plank-log' },
      ],
      this.selection ? '点一块石头，把光放上去' : windy(p) ? '左边在刮风。点材料，再点石头。' : '风小一些了。看看哪块石头还是暗的。',
      '让小灯走一走',
    );
    ui.setTestEnabled(!this.busy);
    this.placeActors();
  }

  private placeActors(): void {
    this.parentRig.show(game.save.metParent);
    this.hero.root.setPosition(L.heroX, L.heroY);
    this.parentRig.root.setPosition(game.save.host === 'parent' ? L.heroX + 50 : L.parentX, L.heroY);
    this.wei.root.setPosition(L.weiX, L.weiY);
    this.hero.face(1);
    this.parentRig.face(1);
  }

  private onHost(): void {
    this.placeActors();
    const heavy = game.save.host === 'child';
    this.speak('swap', heavy ? '现在小朋友来操作。倒木有点重，也可以请爸爸妈妈一起来推。' : '现在爸爸妈妈来操作。可以先问问小朋友，风把光怎样了。');
  }

  private walkHero(x: number): void {
    this.hero.face(x < this.hero.root.x ? -1 : 1);
    this.hero.setWalking(true);
    this.tweens.add({
      targets: this.hero.root,
      x,
      duration: motion(360),
      onComplete: () => this.hero.setWalking(false),
    });
  }

  private offer(): HintOffer | undefined {
    const p = this.puzzle();
    const last = game.save.forest.lastKind;
    if (last === 'wind') return { id: 'f-hint-wind', text: '风从哪边来？有没有什么可以让风不直接吹到花？' };
    if (last === 'dim') return { id: 'f-hint-dim', text: '蘑菇的光，和花上的萤火虫，哪一种更稳？' };
    if (last === 'dark') return { id: 'f-hint-dark', text: '还有石头是暗的。光要连成一条，小灯才走得过去。' };
    if (windy(p) && p.stones[0] === 'flower') return { id: 'f-hint-wind', text: '你看叶子往哪边歪？' };
    return undefined;
  }

  private idle(): void {
    if (this.busy || ui.isBlocked()) return;
    this.speak('idle');
  }

  private speak(reason: TalkReason, situation = ''): void {
    const line = companion().next({
      scene: 'forest',
      host: game.save.host,
      scaffold: game.save.settings.scaffold,
      reason,
      childHasIdea: childHasIdea(game.events, this.selection !== null),
      afterFailure: ['wind', 'dim', 'dark'].includes(game.save.forest.lastKind ?? ''),
      idleMs: this.time.now - this.lastInteract,
      situation,
      lastEvent: game.events[game.events.length - 1],
      recentEvents: game.events,
      saidIds: game.save.said,
      offerHint: this.offer(),
    });
    if (!line) return;
    if (line.id.startsWith('f-hint') || line.id === 'parent-slow') remember(line.id);
    ui.caption(line.text, line.echo);
    if (!line.echo) audio.sfx('talk');
  }

  private onKey(ev: KeyboardEvent): void {
    if (ui.isBlocked()) {
      if (ev.key === 'Escape') ui.closeCard();
      return;
    }
    const map: Record<string, string> = { Digit1: 'flower', Digit2: 'mushroom', Digit3: 'screen', Digit4: 'log' };
    if (map[ev.code]) this.onTray(map[ev.code]);
    if (ev.code === 'Space') {
      ev.preventDefault();
      void this.onTest();
    }
    if (ev.key === 'Escape') ui.caption(null);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(motion(ms), () => resolve()));
  }

  private expose(): void {
    const host = window as Window & { __xiao?: Record<string, unknown> };
    host.__xiao = {
      key: 'forest',
      place: (id: string) => this.onTray(id),
      tap: (x: number, y: number) => this.onTap(x, y),
      test: () => void this.onTest(),
    };
  }
}
