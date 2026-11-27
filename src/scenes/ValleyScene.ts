import Phaser from 'phaser';
import { makeRig, type Rig } from '../actors';
import { audio } from '../audio';
import { childHasIdea, companion, type HintOffer, type TalkReason } from '../companion';
import { CLUES, FONT } from '../copy';
import { makeClouds, makeMotes, type Clouds, type Motes } from '../fx';
import { SH, SW, valley as L } from '../layouts';
import { freshValley, loadOne, setGap, setSupport, unloadOne, valleyTrial, type GapPiece, type ValleyPuzzle, type ValleyTrial } from '../puzzles';
import { motion, noteOnce, syncBackdrop, travel, tween } from '../sceneKit';
import { game, persist, pushEvent, remember, setScene } from '../state';
import { nearest, StageView } from '../stage';
import { ui } from '../ui';
import { rippleWater } from '../water';

type Sel = 'long' | 'short' | 'log' | 'stone' | null;

export class ValleyScene extends Phaser.Scene {
  private back: Phaser.GameObjects.Image | null = null;
  private stage!: StageView;
  private hero!: Rig;
  private parentRig!: Rig;
  private wei!: Rig;
  private clouds!: Clouds;
  private motes!: Motes;
  private cart!: Phaser.GameObjects.Container;
  private wheels: Phaser.GameObjects.Image[] = [];
  private cartBaskets: Phaser.GameObjects.Image[] = [];
  private leftBaskets: Phaser.GameObjects.Image[] = [];
  private rightBaskets: Phaser.GameObjects.Image[] = [];
  private crack!: Phaser.GameObjects.Image;
  private gapSprite!: Phaser.GameObjects.Image;
  private stoneSprite!: Phaser.GameObjects.Image;
  private rings: Phaser.GameObjects.Image[] = [];
  private selection: Sel = null;
  private busy = false;
  private rolling = false;
  private lastInteract = 0;
  private shown = { cart: 3, left: 0, right: 0 };
  private vignette = false;
  private panNoted = false;

  constructor() {
    super('valley');
  }

  create(): void {
    setScene('valley');
    if (game.save.valley.status === 'available') game.save.valley.status = 'active';
    audio.ambient('valley');
    audio.unlock();
    this.cameras.main.setBackgroundColor('#8ecff2');
    this.clouds = makeClouds(this, 3);
    this.stage = new StageView(this, SW, SH);
    this.stage.root.setDepth(5);
    const board = this.add.image(0, 0, 'board-valley').setOrigin(0, 0);
    const water = this.add.image(0, 0, 'water-valley').setOrigin(0, 0);
    this.stage.root.add([board, water]);
    try {
      rippleWater(water);
    } catch {
      /* 没有 WebGL 时河水保持手绘 */
    }
    const crack = L.segs[1];
    const gap = L.segs[2];
    this.crack = this.add.image(crack.x + crack.w / 2, L.plankY + L.plankH / 2, 'plank-crack').setDisplaySize(crack.w - 8, L.plankH);
    this.gapSprite = this.add.image(gap.x + gap.w / 2, L.plankY + L.plankH / 2, 'plank-long').setVisible(false);
    this.stoneSprite = this.add.image(crack.x + crack.w / 2, L.waterTop + 36, 'stone').setScale(0.55).setVisible(false);
    this.cart = this.add.container(L.cartX, L.surfaceY);
    const shadow = this.add.image(10, 8, 'shadow').setScale(0.8);
    const body = this.add.image(0, -70, 'cart').setScale(0.55);
    const w1 = this.add.image(-46, -28, 'wheel').setScale(0.55);
    const w2 = this.add.image(48, -28, 'wheel').setScale(0.55);
    this.wheels = [w1, w2];
    this.cartBaskets = [0, 1, 2].map((i) => this.add.image(-24 + i * 26, -108, 'basket').setScale(0.34));
    this.cart.add([shadow, body, ...this.cartBaskets, w1, w2]);
    const stall = this.add.image(L.stallX, L.surfaceY + 8, 'stall').setOrigin(0.5, 1).setScale(0.72);
    this.leftBaskets = [0, 1, 2].map((i) => this.add.image(L.leftPileX + i * 36, L.surfaceY - 20, 'basket').setScale(0.32));
    this.rightBaskets = [0, 1, 2].map((i) => this.add.image(L.rightPileX + (i - 1) * 34, L.surfaceY - 46, 'basket').setScale(0.32));
    const sign = this.add.image(L.signX, L.signY, 'sign').setScale(0.7);
    const signText = this.add.text(L.signX, L.signY - 18, '旧木牌', { fontFamily: FONT, fontSize: '20px', color: '#5c3a22' }).setOrigin(0.5);
    this.rings = [0, 1].map(() => this.add.image(0, 0, 'ring').setVisible(false));
    const fish = this.add.image(760, 740, 'fish').setScale(0.8);
    this.tweens.add({ targets: fish, x: 1040, duration: 4200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.stage.root.add([
      this.crack,
      this.gapSprite,
      this.stoneSprite,
      this.cart,
      stall,
      ...this.leftBaskets,
      ...this.rightBaskets,
      sign,
      signText,
      fish,
      ...this.rings,
    ]);
    this.hero = makeRig(this, 'child', 0.38);
    this.parentRig = makeRig(this, 'parent', 0.44);
    this.wei = makeRig(this, 'wei', 0.32);
    this.stage.root.add([this.hero.root, this.parentRig.root, this.wei.root]);
    this.motes = makeMotes(this, this.stage.root, true);
    this.placeActors();
    this.layout();
    this.stage.centerOn(780);
    if (!this.vignette) {
      this.cameras.main.postFX?.addVignette(0.5, 0.5, 0.84, 0.2);
      this.vignette = true;
    }
    const p = this.puzzle();
    this.shown = { cart: p.cart, left: p.left, right: p.right };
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
    if (!game.save.sawValleyCoach) {
      game.save.sawValleyCoach = true;
      persist();
      this.time.delayedCall(500, () => this.speak('arrive', '先看看桥和果车。想试的时候，点下面的材料，再点发亮的地方。'));
    } else {
      this.speak('arrive', '又回到河谷了。上次放下的东西还在。');
    }
    this.cameras.main.fadeIn(360, 20, 36, 48);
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
      this.clouds.destroy();
      this.motes.destroy();
    });
  }

  update(time: number, delta: number): void {
    this.hero.update(time);
    this.parentRig.update(time);
    this.wei.update(time);
    this.clouds.update(time, this.input.activePointer.x);
    this.motes.update(delta, 0.4);
    if (this.rolling) for (const w of this.wheels) w.rotation += 0.22;
    const pulse = 0.45 + Math.sin(time / 200) * 0.4;
    for (const ring of this.rings) ring.setAlpha(pulse);
    if (!this.panNoted && this.stage.canPan && !game.save.sawPanHint) {
      this.panNoted = true;
      game.save.sawPanHint = true;
      persist();
      ui.toast('左右拖动，或点「向左看」，能看见整条河。');
    }
  }

  private layout = (): void => {
    this.back = syncBackdrop(this, 'valley', this.back);
    this.stage.layout(78, 150);
  };

  private puzzle(): ValleyPuzzle {
    return game.save.valley.puzzle;
  }

  private onTray(id: string): void {
    if (this.busy || ui.isBlocked()) return;
    this.lastInteract = this.time.now;
    const p = this.puzzle();
    if (id === 'unload') {
      if (p.cart <= 0) return;
      this.commit(unloadOne(p), 'unload');
      return;
    }
    if (id === 'load') {
      if (p.left <= 0) return;
      this.commit(loadOne(p), 'load');
      return;
    }
    if (id === 'stone') {
      if (p.support) {
        this.commit(setSupport(p, false), 'stone-off');
        return;
      }
      this.selection = this.selection === 'stone' ? null : 'stone';
      pushEvent('select', 'stone');
      this.refresh();
      return;
    }
    const piece = id as GapPiece;
    if (piece !== 'long' && piece !== 'short' && piece !== 'log') return;
    if (p.gap === piece) {
      this.commit(setGap(p, piece), 'gap-off');
      return;
    }
    this.selection = this.selection === piece ? null : piece;
    pushEvent('select', piece);
    this.refresh();
  }

  private onTap(x: number, y: number): void {
    if (this.busy || ui.isBlocked()) return;
    this.lastInteract = this.time.now;
    const p = this.puzzle();
    const gap = L.segs[2];
    const crack = L.segs[1];
    const gapHit = near(x, y, gap.x + gap.w / 2, L.plankY, 78);
    const crackHit = near(x, y, crack.x + crack.w / 2, L.plankY, 78);
    if (this.selection && this.selection !== 'stone' && gapHit) {
      this.commit(setGap(p, this.selection), this.selection);
      return;
    }
    if (this.selection === 'stone' && crackHit) {
      this.commit(setSupport(p, true), 'stone');
      return;
    }
    if (!this.selection && p.gap && gapHit) {
      this.commit(setGap(p, p.gap), 'gap-off');
      return;
    }
    if (!this.selection && p.support && crackHit) {
      this.commit(setSupport(p, false), 'stone-off');
      return;
    }
    const spot = nearest(x, y, [
      { id: 'v-sign', x: L.signX, y: L.signY, r: 50 },
      { id: 'v-cart', x: L.cartX, y: L.surfaceY - 40, r: 70 },
      { id: 'v-crack', x: crack.x + crack.w / 2, y: L.plankY, r: 60 },
      { id: 'v-gap', x: gap.x + gap.w / 2, y: L.plankY, r: 60 },
      { id: 'v-water', x: 800, y: 700, r: 90 },
      { id: 'v-pile', x: L.leftPileX, y: L.surfaceY + 30, r: 50 },
    ]);
    if (spot) {
      this.inspect(spot.id);
      return;
    }
    if (x > 460) {
      this.hero.face(1);
      this.speak('inspect', '河在中间。想知道桥行不行，就让果车去试一试。');
      return;
    }
    this.walkHero(Phaser.Math.Clamp(x, 70, 400));
  }

  private inspect(id: string): void {
    if (!game.save.valley.clues.includes(id)) {
      game.save.valley.clues.push(id);
      persist();
    }
    pushEvent('inspect', id);
    this.hero.face(xOf(id) < this.hero.root.x ? -1 : 1);
    this.speak('inspect', CLUES[id] ?? '你看了看这里。');
  }

  private commit(next: ValleyPuzzle, detail: string): void {
    game.save.valley.puzzle = next;
    this.selection = null;
    persist();
    pushEvent(detail === 'load' || detail === 'unload' ? detail : 'place', detail);
    audio.sfx('place');
    this.motes.burst(L.cartX, L.surfaceY - 40, 0xffe2b0, 6);
    this.refresh();
    this.speak('action');
  }

  private async onTest(): Promise<void> {
    if (this.busy || ui.isBlocked()) return;
    const p = this.puzzle();
    if (game.save.valley.status === 'complete' && p.right >= 3) {
      game.save.valley.puzzle = freshValley();
      game.save.valley.lastKind = null;
      this.selection = null;
      this.cart.setPosition(L.cartX, L.surfaceY);
      this.crack.setAngle(0);
      persist();
      this.shown = { cart: 3, left: 0, right: 0 };
      this.refresh();
      this.speak('arrive', '材料和果子都回到开始的样子。可以再试一种办法。');
      return;
    }
    let result: ValleyTrial;
    try {
      result = valleyTrial(p);
    } catch {
      ui.toast('刚才那一下没看清，我们回到试试之前。');
      return;
    }
    const before = { cart: p.cart, left: p.left, right: p.right };
    game.save.valley.puzzle = result.next;
    game.save.valley.tries += 1;
    game.save.valley.lastKind = result.kind;
    game.save.valley.trials = [result.note, ...game.save.valley.trials].slice(0, 8);
    if (result.done) game.save.valley.status = 'complete';
    persist();
    pushEvent(`trial-${result.kind}`, result.kind);
    this.busy = true;
    ui.setTestEnabled(false);
    this.selection = null;
    this.refresh();
    this.shown = before;
    this.renderCounts();
    try {
      await this.animate(before, result);
    } catch {
      ui.toast('刚才那一下没看清，结果已经记下了。');
    }
    if (!this.scene.isActive()) return;
    this.shown = { cart: result.next.cart, left: result.next.left, right: result.next.right };
    this.renderCounts();
    this.busy = false;
    this.rolling = false;
    this.cart.setPosition(result.done ? L.stallX - 80 : L.cartX, L.surfaceY);
    this.speak('result', result.note);
    this.resultCard(result);
    this.refresh();
  }

  private async animate(before: { cart: number; left: number; right: number }, result: ValleyTrial): Promise<void> {
    this.rolling = true;
    const home = L.cartX;
    if (result.kind === 'gap' || result.kind === 'short' || result.kind === 'empty') {
      const x = L.segs[2].x - 20;
      await tween(this, this.cart, { x }, 700);
      if (result.kind !== 'empty') {
        await tween(this, this.cart, { angle: result.kind === 'short' ? 16 : 8, y: L.surfaceY + 28 }, 240);
        audio.sfx('bend');
        if (!game.save.settings.reduceMotion) this.cameras.main.shake(90, 0.0015);
        await this.wait(280);
        await tween(this, this.cart, { angle: 0, y: L.surfaceY, x: home }, 520);
      } else {
        await tween(this, this.cart, { x: home }, 400);
      }
      this.rolling = false;
      return;
    }
    if (result.kind === 'bend') {
      const seg = result.where === 'gap' ? L.segs[2] : L.segs[1];
      const target = result.where === 'gap' ? this.gapSprite : this.crack;
      await tween(this, this.cart, { x: seg.x + seg.w / 2 }, 800);
      audio.sfx('bend');
      await tween(this, target, { angle: 14, y: target.y + 18 }, 260);
      this.shown.cart = 0;
      this.renderCounts();
      audio.sfx('splash');
      this.motes.burst(seg.x + seg.w / 2, L.waterTop, 0xd4f4ff, 14);
      if (!game.save.settings.reduceMotion) this.cameras.main.shake(120, 0.002);
      await this.wait(420);
      await tween(this, this.cart, { x: home }, 640);
      await tween(this, target, { angle: 0, y: result.where === 'gap' ? L.plankY + L.plankH / 2 : L.plankY + L.plankH / 2 }, 280);
      this.rolling = false;
      return;
    }
    await tween(this, this.cart, { x: L.stallX - 90 }, 1400);
    this.rolling = false;
    if (result.delivered > 0) {
      this.shown.cart = 0;
      this.shown.right = before.right + result.delivered;
      this.renderCounts();
      audio.sfx('success');
      this.motes.burst(L.stallX, L.surfaceY - 80, 0xffe08a, 16);
      this.hero.celebrate();
    }
    if (!result.done) {
      this.rolling = true;
      await tween(this, this.cart, { x: home }, 800);
      this.rolling = false;
    }
  }

  private resultCard(result: ValleyTrial): void {
    const tries = game.save.valley.tries;
    if (result.done) {
      game.pendingPraise = 'valley';
      ui.card({
        kicker: '做到了',
        title: '果子都到了对岸',
        body: `${result.note}你试了 ${tries} 次。每一次都让桥的事情更清楚一点。`,
        buttons: [
          { label: '回营地', primary: true, testid: 'result-next', onClick: () => travel(this, 'camp', '营地', '果车过桥') },
          {
            label: '再送一次',
            onClick: () => {
              ui.closeCard();
              void this.onTest();
            },
          },
        ],
      });
      return;
    }
    const again = result.kind === 'crossed' ? '再送一趟' : '我再改改';
    ui.card({
      kicker: '这次看到的',
      title: result.kind === 'crossed' ? '这一趟过去了' : '先看看发生了什么',
      body: result.note,
      buttons: [{ label: again, primary: true, testid: 'result-next', onClick: () => ui.closeCard() }],
    });
  }

  private refresh(): void {
    const p = this.puzzle();
    const done = p.right >= 3;
    this.gapSprite.setVisible(!!p.gap);
    if (p.gap) {
      const key = p.gap === 'long' ? 'plank-long' : p.gap === 'short' ? 'plank-short' : 'plank-log';
      this.gapSprite.setTexture(key);
      const seg = L.segs[2];
      const width = p.gap === 'short' ? seg.w * 0.52 : seg.w - 6;
      this.gapSprite.setDisplaySize(width, p.gap === 'log' ? L.plankH + 10 : L.plankH);
      this.gapSprite.setPosition(seg.x + seg.w / 2, L.plankY + L.plankH / 2);
    }
    this.stoneSprite.setVisible(p.support);
    this.placeActors();
    const gapRing = this.rings[0];
    const crackRing = this.rings[1];
    const gap = L.segs[2];
    const crack = L.segs[1];
    gapRing.setPosition(gap.x + gap.w / 2, L.plankY).setVisible(!!this.selection && this.selection !== 'stone');
    crackRing.setPosition(crack.x + crack.w / 2, L.plankY).setVisible(this.selection === 'stone');
    const objective = done
      ? '果子都到了对岸'
      : p.right > 0
        ? '对岸已经有果子了，还可以再送'
        : p.gap || p.support || p.cart < 3
          ? '试试怎样把三筐果子送到对岸'
          : '看看桥、果车，还有河边的材料';
    ui.setHud('河谷 · 果车过桥', objective, `车上 ${p.cart} · 岸边 ${p.left} · 对岸 ${p.right}/3`, true);
    ui.setTray(
      [
        { id: 'long', label: p.gap === 'long' ? '拿回长板' : '长木板', icon: 'plank-long', selected: this.selection === 'long' },
        { id: 'short', label: p.gap === 'short' ? '拿回短板' : '短木板', icon: 'plank-short', selected: this.selection === 'short' },
        { id: 'log', label: p.gap === 'log' ? '拿回圆木' : '圆木', icon: 'plank-log', selected: this.selection === 'log' },
        { id: 'stone', label: p.support ? '拿回溪石' : '溪石', icon: 'stone', selected: this.selection === 'stone' },
        { id: 'unload', label: '拿下一筐', icon: 'basket', dim: p.cart <= 0 },
        { id: 'load', label: '装上一筐', icon: 'basket', dim: p.left <= 0 },
      ],
      this.selection === 'stone' ? '点裂开的木板，把溪石垫下去' : this.selection ? '点缺口上发亮的地方' : '点一种材料，再点桥上发亮的位置',
      done ? '再玩一次' : '试一试',
    );
    ui.setTestEnabled(!this.busy);
    if (!this.busy) this.shown = { cart: p.cart, left: p.left, right: p.right };
    this.renderCounts();
  }

  private renderCounts(): void {
    this.cartBaskets.forEach((b, i) => b.setVisible(i < this.shown.cart));
    this.leftBaskets.forEach((b, i) => b.setVisible(i < this.shown.left));
    this.rightBaskets.forEach((b, i) => b.setVisible(i < this.shown.right));
  }

  private placeActors(): void {
    const show = game.save.metParent;
    this.parentRig.show(show);
    const childX = game.save.host === 'parent' && show ? L.heroX - 20 : L.heroX;
    const parentX = game.save.host === 'parent' && show ? L.heroX + 36 : L.parentX;
    this.hero.root.setPosition(childX, L.surfaceY);
    this.parentRig.root.setPosition(parentX, L.surfaceY);
    this.wei.root.setPosition(L.weiX, L.weiY);
    this.hero.face(1);
    this.parentRig.face(1);
  }

  private onHost(): void {
    this.placeActors();
    this.speak('swap', game.save.host === 'parent' ? '现在爸爸妈妈来操作。可以先问问小朋友想先动哪一块。' : '现在小朋友来操作。我听你的。');
  }

  private walkHero(x: number): void {
    const from = this.hero.root.x;
    this.hero.face(x < from ? -1 : 1);
    this.hero.setWalking(true);
    this.tweens.add({
      targets: this.hero.root,
      x,
      duration: motion(Math.max(200, Math.abs(x - from) * 4)),
      ease: 'Sine.easeInOut',
      onUpdate: () => audio.sfx('walk'),
      onComplete: () => this.hero.setWalking(false),
    });
  }

  private offer(): HintOffer | undefined {
    const p = this.puzzle();
    const last = game.save.valley.lastKind;
    if (last === 'bend') return { id: 'h-weight', text: '车上的果子，一定要一次都送过去吗？裂开的板下面，能不能有个帮手？' };
    if (last === 'short') return { id: 'h-short', text: '这块板有没有挨到缺口的两边？' };
    if (!p.gap) return { id: 'h-gap', text: '空着的那一截，怎样才能让车轮踩得到？' };
    if (p.gap === 'long' && !p.support && p.cart >= 2) return { id: 'h-support', text: '裂开的木板如果下面托着石头，和现在会有什么不一样？' };
    if (p.gap === 'log' && p.cart >= 3) return { id: 'h-log', text: '圆木和长木板，哪一个看起来更平？' };
    return undefined;
  }

  private idle(): void {
    if (this.busy || ui.isBlocked()) return;
    this.speak('idle');
  }

  private speak(reason: TalkReason, situation = ''): void {
    const line = companion().next({
      scene: 'valley',
      host: game.save.host,
      scaffold: game.save.settings.scaffold,
      reason,
      childHasIdea: childHasIdea(game.events, this.selection !== null),
      afterFailure: ['bend', 'short', 'gap'].includes(game.save.valley.lastKind ?? ''),
      idleMs: this.time.now - this.lastInteract,
      situation,
      lastEvent: game.events[game.events.length - 1],
      recentEvents: game.events,
      saidIds: game.save.said,
      offerHint: this.offer(),
    });
    if (!line) return;
    if (line.id.startsWith('h-') || line.id === 'parent-slow') remember(line.id);
    ui.caption(line.text, line.echo);
    if (!line.echo) audio.sfx('talk');
  }

  private onKey(ev: KeyboardEvent): void {
    if (ui.isBlocked()) {
      if (ev.key === 'Escape') ui.closeCard();
      return;
    }
    const map: Record<string, string> = { Digit1: 'long', Digit2: 'short', Digit3: 'log', Digit4: 'stone', Digit5: 'unload', Digit6: 'load' };
    if (map[ev.code]) this.onTray(map[ev.code]);
    if (ev.code === 'Space') {
      ev.preventDefault();
      void this.onTest();
    }
    if (ev.code === 'ArrowLeft') this.walkHero(Math.max(70, this.hero.root.x - 80));
    if (ev.code === 'ArrowRight') this.walkHero(Math.min(400, this.hero.root.x + 80));
    if (ev.key === 'Escape') ui.caption(null);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(motion(ms), () => resolve()));
  }

  private expose(): void {
    const host = window as Window & { __xiao?: Record<string, unknown> };
    host.__xiao = {
      key: 'valley',
      place: (id: string) => this.onTray(id),
      tap: (x: number, y: number) => this.onTap(x, y),
      test: () => void this.onTest(),
    };
  }
}

function near(x: number, y: number, cx: number, cy: number, r: number): boolean {
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function xOf(id: string): number {
  if (id === 'v-sign') return L.signX;
  if (id === 'v-gap') return L.segs[2].x;
  if (id === 'v-crack') return L.segs[1].x;
  return L.cartX;
}
