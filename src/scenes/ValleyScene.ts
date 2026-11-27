import Phaser from 'phaser';
import { makeRig, type Rig } from '../actors';
import { audio } from '../audio';
import { abortCompanion, childHasIdea, companion, type CompanionContext, type TalkReason } from '../companion';
import { FACTS } from '../copy';
import { makeClouds, makeMotes, type Clouds, type Motes } from '../fx';
import { SH, SW, valley as L } from '../layouts';
import {
  addEvidence,
  clearEvidence,
  delivered,
  freshValley,
  launchFerry,
  moveBox,
  trialBridge,
  valleyDone,
  type BoxPlace,
  type ValleyPuzzle,
} from '../puzzles';
import { motion, noteOnce, syncBackdrop, travel, tween } from '../sceneKit';
import { game, persist, pushEvent, remember, setScene } from '../state';
import { nearest, StageView } from '../stage';
import { ui } from '../ui';

export class ValleyScene extends Phaser.Scene {
  private back: Phaser.GameObjects.Image | null = null;
  private stage!: StageView;
  private hero!: Rig;
  private parentRig!: Rig;
  private wei!: Rig;
  private beaver!: Phaser.GameObjects.Image;
  private heron!: Phaser.GameObjects.Image;
  private boat!: Phaser.GameObjects.Image;
  private deck!: Phaser.GameObjects.Image;
  private clouds!: Clouds;
  private motes!: Motes;
  private cart!: Phaser.GameObjects.Container;
  private wheels: Phaser.GameObjects.Image[] = [];
  private crates: Phaser.GameObjects.Image[] = [];
  private busy = false;
  private rolling = false;
  private lastInteract = 0;
  private lastMove = 0;
  private vignette = false;

  constructor() {
    super('valley');
  }

  create(): void {
    setScene('valley');
    if (game.save.valley.status === 'available' || game.save.valley.status === 'locked') game.save.valley.status = 'active';
    audio.ambient('valley');
    audio.unlock();
    this.cameras.main.setBackgroundColor('#8ecff2');
    this.clouds = makeClouds(this, 3);
    this.stage = new StageView(this, SW, SH);
    this.stage.root.setDepth(5);
    this.stage.root.add(this.add.image(0, 0, 'board-valley').setOrigin(0, 0));
    this.deck = this.add.image(790, L.plankY + 8, 'plank-long').setDisplaySize(520, 22);
    this.cart = this.add.container(L.cartX, L.surfaceY);
    const body = this.add.image(0, -70, 'cart').setScale(0.55);
    this.wheels = [-46, 48].map((x) => this.add.image(x, -28, 'wheel').setScale(0.5));
    this.cart.add([this.add.image(8, 6, 'shadow'), body, ...this.wheels]);
    this.crates = [];
    for (let i = 0; i < 9; i++) this.crates.push(this.add.image(0, 0, 'crate').setScale(0.28));
    this.beaver = this.add.image(210, L.surfaceY - 20, 'beaver').setScale(0.55);
    this.heron = this.add.image(470, 640, 'heron').setScale(0.85);
    this.boat = this.add.image(620, 700, 'boat').setScale(1.15);
    const stall = this.add.image(L.stallX, L.surfaceY + 6, 'stall').setOrigin(0.5, 1).setScale(0.7);
    this.stage.root.add([this.deck, this.cart, ...this.crates, this.beaver, this.heron, this.boat, stall]);
    this.hero = makeRig(this, 'child', 0.34);
    this.parentRig = makeRig(this, 'parent', 0.4);
    this.wei = makeRig(this, 'wei', 0.28);
    this.stage.root.add([this.hero.root, this.parentRig.root, this.wei.root]);
    this.motes = makeMotes(this, this.stage.root, true);
    this.layout();
    this.stage.centerOn(760);
    if (!this.vignette) {
      this.cameras.main.postFX?.addVignette(0.5, 0.5, 0.86, 0.18);
      this.vignette = true;
    }
    this.stage.onTap = (x, y) => this.onTap(x, y);
    ui.playMode(true);
    ui.setHandlers({
      onTray: (id) => this.onTray(id),
      onTest: () => void this.onTest(),
      onBack: () => travel(this, 'camp', '营地', '回来了'),
      onHost: () => this.afterHost(),
      onPan: (dir) => this.stage.nudge(dir * 160),
      onReplay: () => ui.caption(game.lastLine, false, 'record'),
      onDemo: () => this.demo(),
    });
    this.expose();
    this.refresh();
    this.placeActors();
    noteOnce();
    this.lastInteract = this.time.now;
    const intro = game.save.valley.puzzle.evidence.includes('beaver-saw-cart')
      ? '又回到桥头。箱子还是上次放下的样子。'
      : '河狸说：今早有车从这儿过去。三箱果子已经在车上，桥板轻轻沉了一点。你可以卸货、问他，或者去看渡船。';
    if (!game.save.valley.puzzle.evidence.includes('beaver-saw-cart')) {
      game.save.valley.puzzle = addEvidence(game.save.valley.puzzle, 'beaver-saw-cart');
      persist();
    }
    this.speak('arrive', intro);
    this.cameras.main.fadeIn(360, 20, 36, 48);
    const idle = this.time.addEvent({ delay: 3000, loop: true, callback: () => this.idle() });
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
    this.motes.update(delta, 0.3);
    if (this.rolling) for (const w of this.wheels) w.rotation += 0.2;
    if (this.boat.visible) this.boat.y = 700 + Math.sin(time / 500) * 3;
  }

  private layout = (): void => {
    this.back = syncBackdrop(this, 'valley', this.back);
    this.stage.layout(78, 168);
  };

  private pz(): ValleyPuzzle {
    return game.save.valley.puzzle;
  }

  private onTray(id: string): void {
    if (this.busy || ui.isBlocked()) return;
    this.lastInteract = this.time.now;
    if (id === 'unload') this.shift('cart', 'bank', 'unload');
    else if (id === 'load') this.shift('bank', 'cart', 'load');
    else if (id === 'to-dock') this.shift(this.pz().cart > 0 ? 'cart' : 'bank', 'dock', 'to-dock');
    else if (id === 'from-dock') this.shift('dock', 'bank', 'from-dock');
    else if (id === 'ask-beaver') this.askBeaver();
    else if (id === 'ask-heron') this.askHeron();
    else if (id === 'ferry') void this.onFerry();
    else if (id === 'secret') this.openSecret();
  }

  private shift(from: BoxPlace, to: BoxPlace, detail: string): void {
    const now = performance.now();
    if (now - this.lastMove < 380) return;
    const next = moveBox(this.pz(), from, to);
    if (!next) {
      this.speak('inspect', to === 'dock' && !this.pz().ferryOpen ? '渡船今天歇着。' : '这边没有可以搬的箱子。');
      return;
    }
    this.lastMove = now;
    game.save.valley.puzzle = next;
    persist();
    pushEvent(detail, detail);
    audio.sfx('place');
    this.refresh();
    this.speak('action');
  }

  private onTap(x: number, y: number): void {
    if (this.busy || ui.isBlocked()) return;
    this.lastInteract = this.time.now;
    const hit = nearest(x, y, [
      { id: 'beaver', x: this.beaver.x, y: this.beaver.y, r: 70 },
      { id: 'heron', x: this.heron.x, y: this.heron.y, r: 70 },
      { id: 'boat', x: this.boat.x, y: this.boat.y, r: 80 },
      { id: 'bridge', x: 790, y: L.plankY, r: 70 },
      { id: 'cart', x: L.cartX, y: L.surfaceY - 40, r: 70 },
    ]);
    if (!hit) {
      if (x < 460) this.walkHero(Phaser.Math.Clamp(x, 80, 400));
      return;
    }
    if (hit.id === 'beaver') this.askBeaver();
    else if (hit.id === 'heron' || hit.id === 'boat') this.askHeron();
    else if (hit.id === 'bridge') this.speak('inspect', '桥板压着车，三箱的时候沉得最明显。');
    else this.speak('inspect', `车上现在有 ${this.pz().cart} 箱。`);
  }

  private askBeaver(): void {
    const known = this.pz().evidence.includes('beaver-roof');
    ui.card({
      kicker: '河狸',
      title: '桥头',
      body: known ? FACTS['beaver-roof'] : FACTS['beaver-saw-cart'],
      buttons: [
        { label: '它里面有东西吗？', testid: 'ask-it', onClick: () => this.clarifyBeaver() },
        { label: '重听', onClick: () => { audio.sfx('talk'); } },
        { label: '先去做事', primary: true, onClick: () => ui.closeCard() },
      ],
    });
  }

  private clarifyBeaver(): void {
    this.speak('inspect', '你是想问河狸，那辆车装了东西吗？');
    ui.card({
      kicker: '小苇',
      title: '你是想问这个吗',
      body: '你是想问河狸，那辆早上的车装了东西吗？',
      buttons: [
        {
          label: '对，问这个',
          primary: true,
          testid: 'ask-confirm',
          onClick: () => {
            game.save.valley.puzzle = addEvidence(this.pz(), 'beaver-roof');
            persist();
            ui.card({
              kicker: '河狸',
              title: '他看见的',
              body: FACTS['beaver-roof'],
              buttons: [
                { label: '卸下一箱', onClick: () => { ui.closeCard(); this.shift('cart', 'bank', 'unload'); } },
                { label: '去看渡口', onClick: () => { ui.closeCard(); this.stage.centerOn(500); } },
                { label: '知道了', primary: true, onClick: () => ui.closeCard() },
              ],
            });
          },
        },
        { label: '我再想想', onClick: () => ui.closeCard() },
      ],
    });
  }

  private askHeron(): void {
    if (!this.pz().ferryOpen) {
      this.speak('inspect', '渡船今天歇着。');
      return;
    }
    game.save.valley.puzzle = addEvidence(this.pz(), 'heron-empty');
    persist();
    ui.card({
      kicker: '鹭鸶',
      title: '渡口',
      body: FACTS['heron-empty'],
      buttons: [
        { label: '把箱子放到船上', onClick: () => { ui.closeCard(); this.shift(this.pz().cart > 0 ? 'cart' : 'bank', 'dock', 'to-dock'); } },
        { label: '重听', onClick: () => audio.sfx('talk') },
        { label: '知道了', primary: true, onClick: () => ui.closeCard() },
      ],
    });
  }

  private async onTest(): Promise<void> {
    if (this.busy || ui.isBlocked()) return;
    if (valleyDone(this.pz())) {
      this.finishShare();
      return;
    }
    const before = this.pz().cart;
    const result = trialBridge(this.pz());
    game.save.valley.puzzle = result.next;
    game.save.valley.tries += 1;
    game.save.valley.lastKind = result.kind;
    game.save.valley.trials = [result.note, ...game.save.valley.trials].slice(0, 8);
    if (result.done) {
      game.save.valley.status = 'complete';
      if (game.save.forest.status === 'locked') game.save.forest.status = 'available';
      game.save.lastDiscovery = '桥会把太重的车退回来。箱子可以分次过桥，也可以上船。';
    }
    persist();
    pushEvent('trial-' + result.kind, result.kind);
    this.busy = true;
    ui.setTestEnabled(false);
    this.rolling = true;
    const home = L.cartX;
    if (result.kind === 'sink') {
      await tween(this, this.cart, { x: 700 }, 700);
      await tween(this, this.deck, { angle: 8, y: L.plankY + 18 }, 220);
      audio.sfx('bend');
      if (!game.save.settings.reduceMotion) this.cameras.main.shake(80, 0.0015);
      await this.wait(280);
      await tween(this, this.cart, { x: home }, 500);
      await tween(this, this.deck, { angle: 0, y: L.plankY + 8 }, 200);
    } else if (result.kind === 'empty') {
      await tween(this, this.cart, { x: L.stallX - 120 }, 900);
      await tween(this, this.cart, { x: home }, 700);
    } else {
      if (result.kind === 'dip') {
        this.deck.angle = 3;
        audio.sfx('bend');
      }
      await tween(this, this.cart, { x: L.stallX - 120 }, 1100);
      this.deck.angle = 0;
      audio.sfx('success');
      this.motes.burst(L.stallX, L.surfaceY - 60, 0xffe08a, 12);
      if (!result.done) await tween(this, this.cart, { x: home }, 700);
    }
    if (!this.scene.isActive()) return;
    this.rolling = false;
    this.busy = false;
    this.refresh();
    this.speak('result', result.note);
    ui.card({
      kicker: '这次看到的',
      title: result.done ? '果子送到了' : result.kind === 'sink' ? '桥板沉下去了' : '车过去了',
      body: `${result.note}车上刚才是 ${before} 箱。`,
      buttons: result.done
        ? [
            { label: '告诉家长这一件', primary: true, testid: 'result-next', onClick: () => this.share(true) },
            { label: '自己留着', onClick: () => this.share(false) },
          ]
        : [{ label: '我再改改', primary: true, testid: 'result-next', onClick: () => ui.closeCard() }],
    });
  }

  private async onFerry(): Promise<void> {
    if (this.busy || ui.isBlocked()) return;
    const result = launchFerry(this.pz());
    if (!result.ok) {
      this.speak('inspect', result.note);
      return;
    }
    game.save.valley.puzzle = result.next;
    game.save.valley.tries += 1;
    game.save.valley.trials = [result.note, ...game.save.valley.trials].slice(0, 8);
    if (result.done) {
      game.save.valley.status = 'complete';
      if (game.save.forest.status === 'locked') game.save.forest.status = 'available';
      game.save.lastDiscovery = '渡船可以把箱子送到对岸，不一定非要走那座会沉的桥。';
    }
    persist();
    this.busy = true;
    await tween(this, this.boat, { x: 1100 }, motion(900));
    audio.sfx('splash');
    await tween(this, this.boat, { x: 520 }, motion(900));
    this.busy = false;
    if (!this.scene.isActive()) return;
    this.refresh();
    this.speak('result', result.note);
    ui.card({
      kicker: '渡船',
      title: result.done ? '果子送到了' : '船靠岸了',
      body: result.note,
      buttons: result.done
        ? [
            { label: '告诉家长这一件', primary: true, testid: 'result-next', onClick: () => this.share(true) },
            { label: '自己留着', onClick: () => this.share(false) },
          ]
        : [{ label: '继续', primary: true, testid: 'result-next', onClick: () => ui.closeCard() }],
    });
  }

  private share(tell: boolean): void {
    game.save.sharedWithParent = tell;
    game.pendingPraise = 'valley';
    persist();
    ui.closeCard();
    travel(this, 'camp', '营地', '果车过桥');
  }

  private finishShare(): void {
    ui.card({
      kicker: '已经送到',
      title: '要不要讲给家长听',
      body: game.save.lastDiscovery ?? '三箱都到了对岸。',
      buttons: [
        { label: '讲给家长', primary: true, onClick: () => this.share(true) },
        { label: '自己留着', onClick: () => this.share(false) },
      ],
    });
  }

  private openSecret(): void {
    let capacity: 1 | 2 | 3 = 2;
    let ferryOpen = true;
    let note = '';
    const paint = () => {
      ui.card({
        kicker: '只有出题的人看着',
        title: '布置桥上的谜面',
        body: `桥这次最多稳稳送过 ${capacity} 箱。渡船${ferryOpen ? '开着' : '今天休息'}。写给自己的话不会出现在对方屏幕上。`,
        buttons: [
          { label: '桥：1箱', onClick: () => { capacity = 1; paint(); } },
          { label: '桥：2箱', onClick: () => { capacity = 2; paint(); } },
          { label: '桥：3箱', onClick: () => { capacity = 3; paint(); } },
          { label: ferryOpen ? '让渡船休息' : '渡船开着', onClick: () => { ferryOpen = !ferryOpen; paint(); } },
          {
            label: '写一句只有自己看见的话',
            onClick: () => {
              note = note || '桥这次只能稳稳送一箱';
              paint();
            },
          },
          {
            label: '交给对方',
            primary: true,
            testid: 'secret-hand',
            onClick: () => this.applySecret(capacity, ferryOpen, note),
          },
          { label: '取消', onClick: () => ui.closeCard() },
        ],
      });
    };
    paint();
  }

  private applySecret(capacity: 1 | 2 | 3, ferryOpen: boolean, note: string): void {
    const setter = game.save.host;
    game.save.secret = { active: true, chapter: 'valley', setter, capacity, ferryOpen, wind: 'breeze', note };
    game.save.valley.puzzle = clearEvidence({ ...freshValley(), capacity, ferryOpen });
    game.save.valley.trials = [];
    game.save.valley.status = 'active';
    game.save.host = setter === 'child' ? 'parent' : 'child';
    game.save.metParent = true;
    abortCompanion();
    persist();
    ui.syncHost();
    ui.card({
      kicker: '换人',
      title: '请把屏幕转过去',
      body: '交给来解谜的人。出题时的那句话不会留在这边。',
      buttons: [
        {
          label: '我来解谜',
          primary: true,
          testid: 'secret-start',
          onClick: () => {
            ui.closeCard();
            this.refresh();
            this.placeActors();
            this.speak('swap', '桥和渡口按新的局面放好了。刚才的证词已经收起来。');
          },
        },
      ],
    });
  }

  private demo(): void {
    this.deck.angle = 7;
    this.time.delayedCall(motion(400), () => {
      this.deck.angle = 0;
    });
    this.speak('inspect', '我把桥板下沉的样子再演一次。箱子没有被我挪动。');
  }

  private refresh(): void {
    const p = this.pz();
    const spots = [
      { x: L.cartX - 10, y: L.surfaceY - 108, n: p.cart },
      { x: 360, y: L.surfaceY - 16, n: p.bank },
      { x: 560, y: 690, n: p.dock },
      { x: L.stallX - 20, y: L.surfaceY - 70, n: p.byBridge + p.byFerry },
    ];
    let i = 0;
    for (const spot of spots) {
      for (let k = 0; k < spot.n; k++) {
        const crate = this.crates[i++];
        if (!crate) break;
        crate.setVisible(true);
        crate.setPosition(spot.x + k * 22, spot.y - k * 8);
      }
    }
    for (; i < this.crates.length; i++) this.crates[i].setVisible(false);
    this.boat.setVisible(p.ferryOpen);
    this.heron.setVisible(true);
    const secretNote = game.save.secret?.active && game.save.secret.setter === game.save.host ? game.save.secret.note : '';
    ui.setHud(
      '河谷 · 果车过桥',
      valleyDone(p) ? '三箱都到了对岸' : '把三箱果子送到对岸。可以试车，也可以看渡船。',
      `车上 ${p.cart} · 岸边 ${p.bank} · 船上 ${p.dock} · 对岸 ${delivered(p)}/3`,
      true,
    );
    ui.setTray(
      [
        { id: 'unload', label: '卸下一箱', icon: 'crate', dim: p.cart <= 0 },
        { id: 'load', label: '装上一箱', icon: 'crate', dim: p.bank <= 0 },
        { id: 'to-dock', label: '放到渡船', icon: 'boat', dim: !p.ferryOpen || p.cart + p.bank <= 0 },
        { id: 'from-dock', label: '拿回岸边', icon: 'crate', dim: p.dock <= 0 },
        { id: 'ask-beaver', label: '问河狸', icon: 'beaver' },
        { id: 'ask-heron', label: '问鹭鸶', icon: 'heron' },
        { id: 'ferry', label: '开船', icon: 'boat', dim: !p.ferryOpen },
        { id: 'secret', label: '布置谜面', icon: 'sign' },
      ],
      secretNote ? '' : '点按钮就行，不用拖。双击卸货也只会拿下一箱。',
      valleyDone(p) ? '讲给谁听' : '试车',
    );
    ui.setTestEnabled(!this.busy);
    void secretNote;
    this.placeActors();
  }

  private placeActors(): void {
    this.parentRig.show(game.save.metParent);
    this.hero.root.setPosition(120, L.surfaceY);
    this.parentRig.root.setPosition(game.save.host === 'parent' ? 150 : 70, L.surfaceY);
    this.wei.root.setPosition(48, 400);
    this.hero.face(1);
  }

  private afterHost(): void {
    this.placeActors();
    this.refresh();
    this.speak('swap', game.save.host === 'parent' ? '现在爸爸妈妈来操作。出题人的私话不会出现在这里。' : '现在小朋友来操作。');
  }

  private walkHero(x: number): void {
    this.hero.face(x < this.hero.root.x ? -1 : 1);
    this.hero.setWalking(true);
    this.tweens.add({
      targets: this.hero.root,
      x,
      duration: motion(320),
      onComplete: () => this.hero.setWalking(false),
    });
  }

  private idle(): void {
    if (this.busy || ui.isBlocked() || game.save.settings.weiQuiet) return;
    const p = this.pz();
    const offer =
      p.evidence.includes('beaver-roof') && !p.evidence.includes('heron-empty')
        ? { id: 'h-ferry-look', text: '河狸说箱子被挡住了。渡口那边，还能看见什么？' }
        : game.save.valley.lastKind === 'sink'
          ? { id: 'h-weight', text: '桥板是在箱子多的时候沉下去的。少一箱，会一样吗？' }
          : undefined;
    this.speak('idle', '', offer);
  }

  private speak(reason: TalkReason, situation = '', offer?: { id: string; text: string }): void {
    const ctx: CompanionContext = {
      scene: 'valley',
      host: game.save.host,
      scaffold: game.save.settings.scaffold,
      reason,
      childHasIdea: childHasIdea(game.events, false),
      afterFailure: game.save.valley.lastKind === 'sink',
      idleMs: this.time.now - this.lastInteract,
      situation,
      lastEvent: game.events[game.events.length - 1],
      recentEvents: game.events,
      saidIds: game.save.said,
      offerHint: offer,
      quiet: game.save.settings.weiQuiet,
      knownFacts: this.pz().evidence,
      online: game.save.settings.onlineCompanion,
    };
    const line = companion().next(ctx);
    if (!line) {
      ui.setWeiState(game.save.settings.weiQuiet ? 'quiet' : 'listen');
      return;
    }
    if (line.id.startsWith('h-')) remember(line.id);
    game.lastLine = line.text;
    ui.caption(line.text, line.echo, line.mood === 'wonder' ? 'wonder' : reason === 'result' ? 'record' : 'listen');
    if (!line.echo && !game.save.settings.weiQuiet) audio.sfx('talk');
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') {
      ui.closeCard();
      return;
    }
    if (ui.isBlocked()) return;
    const map: Record<string, string> = { Digit1: 'unload', Digit2: 'load', Digit3: 'to-dock', Digit4: 'from-dock', Digit5: 'ferry' };
    if (map[ev.code]) this.onTray(map[ev.code]);
    if (ev.code === 'Space') {
      ev.preventDefault();
      void this.onTest();
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(motion(ms), () => resolve()));
  }

  private expose(): void {
    const host = window as Window & { __xiao?: Record<string, unknown> };
    host.__xiao = {
      key: 'valley',
      place: (id: string) => this.onTray(id),
      test: () => void this.onTest(),
      ferry: () => void this.onFerry(),
      boxes: () => ({ ...this.pz() }),
    };
  }
}
