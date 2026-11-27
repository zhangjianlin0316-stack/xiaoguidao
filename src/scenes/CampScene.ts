import Phaser from 'phaser';
import { makeRig, type Rig } from '../actors';
import { audio } from '../audio';
import { childHasIdea, companion, type TalkReason } from '../companion';
import { makeClouds, makeFireflies, type Clouds, type Fireflies } from '../fx';
import { freshForest, freshValley } from '../puzzles';
import { noteOnce, syncBackdrop, travel } from '../sceneKit';
import { game, persist, pushEvent, remember, setScene } from '../state';
import { nearest } from '../stage';
import { ui } from '../ui';

export class CampScene extends Phaser.Scene {
  private back: Phaser.GameObjects.Image | null = null;
  private hero!: Rig;
  private parentRig!: Rig;
  private wei!: Rig;
  private elder!: Rig;
  private tent!: Phaser.GameObjects.Image;
  private table!: Phaser.GameObjects.Image;
  private flame!: Phaser.GameObjects.Image;
  private glow!: Phaser.GameObjects.Image;
  private clouds!: Clouds;
  private flies!: Fireflies;
  private spotsNow: { id: string; x: number; y: number; r: number }[] = [];
  private lastInteract = 0;
  private vignette = false;
  private groundY = 0;

  constructor() {
    super('camp');
  }

  create(): void {
    setScene('camp');
    audio.ambient('camp');
    audio.unlock();
    this.cameras.main.setBackgroundColor('#f6a36b');
    this.tent = this.add.image(0, 0, 'tent').setDepth(3);
    this.table = this.add.image(0, 0, 'table').setDepth(3);
    this.glow = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffb15a).setDepth(3);
    this.flame = this.add.image(0, 0, 'flame-0').setDepth(4);
    this.hero = makeRig(this, 'child', 0.4);
    this.parentRig = makeRig(this, 'parent', 0.46);
    this.wei = makeRig(this, 'wei', 0.32);
    this.elder = makeRig(this, 'elder', 0.36);
    for (const rig of [this.hero, this.parentRig, this.wei, this.elder]) rig.root.setDepth(5);
    this.clouds = makeClouds(this, 3);
    this.flies = makeFireflies(this, null, [
      { x: 40, y: 80 },
      { x: 90, y: 140 },
    ]);
    this.layout();
    if (!this.vignette) {
      this.cameras.main.postFX?.addVignette(0.5, 0.5, 0.84, 0.2);
      this.vignette = true;
    }
    ui.playMode(true);
    ui.setHandlers({
      onTray: (id) => this.openQuest(id === 'forest' ? 'forest' : 'valley'),
      onBack: () => travel(this, 'title', '小岛', '标题'),
      onHost: () => this.onHost(),
      onTest: () => undefined,
      onPan: () => undefined,
    });
    this.refresh();
    this.input.on('pointerup', this.onPointer, this);
    this.lastInteract = this.time.now;
    noteOnce();
    const praise = game.pendingPraise;
    const told = game.save.sharedWithParent;
    if (praise === 'valley') this.speak('arrive', told ? '果子都到了。你们可以在营地说说刚才桥是怎么沉的。' : '果子都到了。这一件发现先留在探险册里。');
    else if (praise === 'forest') this.speak('arrive', told ? '敲窗的不是人。木牌固定好了，窗可以开着。' : '敲窗声查清了。这一件先不讲出来也很好。');
    else this.speak('arrive', game.save.forest.status === 'locked' ? '营地到了。先从河谷的桥头开始。' : '营地到了。河谷和森林的委托都在。');
    game.pendingPraise = null;
    this.cameras.main.fadeIn(380, 40, 28, 20);
    const idle = this.time.addEvent({ delay: 2800, loop: true, callback: () => this.idle() });
    this.scale.on('resize', this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.layout, this);
      this.input.off('pointerup', this.onPointer, this);
      idle.remove();
      ui.clearHandlers();
      ui.caption(null);
      this.clouds.destroy();
      this.flies.destroy();
    });
  }

  update(time: number): void {
    this.hero.update(time);
    this.parentRig.update(time);
    this.wei.update(time);
    this.elder.update(time);
    this.clouds.update(time, this.input.activePointer.x);
    this.flies.update(time);
    this.flame.setTexture(`flame-${Math.floor(time / 140) % 3}`);
    this.glow.setAlpha(0.55 + Math.sin(time / 180) * 0.2);
  }

  private layout = (): void => {
    this.back = syncBackdrop(this, 'camp', this.back);
    const w = this.scale.width;
    const h = this.scale.height;
    const portrait = h > w * 1.05;
    this.groundY = h * (portrait ? 0.62 : 0.72);
    const s = Phaser.Math.Clamp(Math.min(w, 1200) / 1100, 0.5, 1.1);
    const g = this.groundY;
    this.tent.setPosition(w * (portrait ? 0.22 : 0.16), g - 20).setScale(s * 0.7);
    this.glow.setPosition(w * 0.42, g - 70).setScale(s * 1.3);
    this.flame.setPosition(w * 0.42, g - 78).setScale(s * 0.7);
    this.table.setPosition(w * (portrait ? 0.72 : 0.78), g - 10).setScale(s * 0.72);
    this.hero.root.setPosition(w * 0.34, g);
    this.hero.setScale(0.42 * s);
    this.parentRig.root.setPosition(w * 0.28, g + 4);
    this.parentRig.setScale(0.48 * s);
    this.wei.root.setPosition(w * (portrait ? 0.48 : 0.5), g - 30);
    this.wei.setScale(0.34 * s);
    this.elder.root.setPosition(w * (portrait ? 0.58 : 0.64), g);
    this.elder.setScale(0.38 * s);
    this.hero.face(1);
    this.parentRig.face(1);
    this.elder.face(-1);
    this.placeHost();
    const pinY = g - (portrait ? 150 : 120);
    this.spotsNow = [
      { id: 'elder', x: this.elder.root.x, y: g - 40, r: 70 },
      { id: 'valley', x: this.table.x - 30, y: pinY, r: 54 },
      { id: 'forest', x: this.table.x + 40, y: pinY, r: 54 },
      { id: 'fire', x: this.flame.x, y: this.flame.y, r: 50 },
      { id: 'tent', x: this.tent.x, y: this.tent.y, r: 60 },
    ];
  };

  private refresh(): void {
    const valleyDone = game.save.valley.status === 'complete';
    const forestDone = game.save.forest.status === 'complete';
    ui.setHud('营地', '选一条路，或者和石奶奶说说话。', valleyDone && forestDone ? '两处都走完了' : '样本章节', true);
    ui.setTray(
      [
        { id: 'valley', label: valleyDone ? '果车过桥 ★' : '果车过桥', icon: 'basket' },
        { id: 'forest', label: game.save.forest.status === 'locked' ? '敲窗声（还没开）' : forestDone ? '敲窗声 ★' : '夜里的敲窗声', icon: 'fan' },
      ],
      '点下面出发，也可以点地图和石奶奶',
      null,
    );
    ui.setPanVisible(false);
  }

  private onPointer = (p: Phaser.Input.Pointer): void => {
    if (ui.isBlocked() || p.getDistance() > 14) return;
    this.lastInteract = this.time.now;
    const hit = nearest(p.x, p.y, this.spotsNow);
    if (!hit) {
      this.walkTo(Phaser.Math.Clamp(p.x, 40, this.scale.width - 40));
      return;
    }
    if (hit.id === 'valley' || hit.id === 'forest') this.openQuest(hit.id);
    else if (hit.id === 'elder') this.openQuest(game.save.valley.status === 'complete' && game.save.forest.status !== 'complete' ? 'forest' : 'valley');
    else if (hit.id === 'fire') this.speak('inspect', '火堆暖暖的，不急。');
    else this.speak('inspect', '这是我们的帐篷。进度记在这台设备上，下次还能从这里继续。');
  };

  private walkTo(x: number): void {
    const from = this.hero.root.x;
    this.hero.face(x < from ? -1 : 1);
    this.hero.setWalking(true);
    this.tweens.add({
      targets: this.hero.root,
      x,
      duration: Math.max(180, Math.abs(x - from) * 3),
      ease: 'Sine.easeInOut',
      onComplete: () => this.hero.setWalking(false),
    });
  }

  private openQuest(which: 'valley' | 'forest'): void {
    if (which === 'forest' && game.save.forest.status === 'locked') {
      ui.card({
        kicker: '还没开门',
        title: '夜里的敲窗声',
        body: '先完成河谷的果车过桥，林间驿站才会开。点这里也能听见这句话。',
        buttons: [{ label: '知道了', primary: true, onClick: () => ui.closeCard() }],
      });
      audio.sfx('talk');
      return;
    }
    const title = which === 'valley' ? '果车过桥' : '夜里的敲窗声';
    const story =
      which === 'valley'
        ? '三箱果子要过河。河狸说今早有车过去了。桥板会沉。渡口也有一条船。你可以卸货、问人，或者先去看船。'
        : '林间驿站要开窗透气。窗外有嗒、嗒。松鼠觉得有人敲窗。这是傍晚，声音可以关小，静音时也能看见振动。';
    const extra =
      game.save.host === 'parent'
        ? which === 'valley'
          ? '可以陪孩子比较箱数，也可以一起听河狸和鹭鸶各看见了什么。先听孩子说。'
          : '这一章不要提醒「可以问谁」。看孩子会不会自己区分看见和猜测，或者换一个因素再试。'
        : '';
    const status = game.save[which].status;
    const label = status === 'complete' ? '再走一次' : status === 'active' ? '继续' : '出发';
    ui.card({
      kicker: which === 'valley' ? '河谷' : '森林',
      title,
      body: extra ? `${story}${extra}` : story,
      buttons: [
        { label, primary: true, testid: `go-${which}`, onClick: () => this.depart(which) },
        { label: '先留在营地', onClick: () => ui.closeCard() },
      ],
    });
  }

  private depart(which: 'valley' | 'forest'): void {
    const chapter = game.save[which];
    if (chapter.status === 'complete') {
      chapter.puzzle = which === 'valley' ? freshValley() : freshForest();
      chapter.lastKind = null;
    } else {
      chapter.status = 'active';
    }
    persist();
    pushEvent('accept-quest', which);
    const title = which === 'valley' ? '河谷' : '森林';
    const sub = which === 'valley' ? '果车过桥' : '夜里的敲窗声';
    travel(this, which, title, sub);
  }

  private onHost(): void {
    this.placeHost();
    this.speak('swap', game.save.host === 'parent' ? '现在爸爸妈妈来操作。可以先问问小朋友想去哪边。' : '现在小朋友来操作。想去河谷还是森林，都可以。');
  }

  private placeHost(): void {
    const show = game.save.metParent;
    this.parentRig.show(show);
    if (show && game.save.host === 'parent') this.parentRig.root.setDepth(6);
    else this.hero.root.setDepth(6);
    this.wei.root.setDepth(7);
  }

  private idle(): void {
    if (ui.isBlocked()) return;
    if (this.time.now - this.lastInteract < 9000) return;
    const both = game.save.valley.status === 'complete' && game.save.forest.status === 'complete';
    this.speak('idle', '', both ? { id: 'camp-rest', text: '两处都走完了。可以在火边坐一会儿，也可以再走一次。' } : { id: 'camp-go', text: game.save.forest.status === 'locked' ? '桥头的委托还开着。' : '河谷和森林的委托都在营地。' });
  }

  private speak(reason: TalkReason, situation = '', offer?: { id: string; text: string }): void {
    const line = companion().next({
      scene: 'camp',
      host: game.save.host,
      scaffold: game.save.settings.scaffold,
      reason,
      childHasIdea: childHasIdea(game.events, false),
      afterFailure: false,
      idleMs: this.time.now - this.lastInteract,
      situation,
      lastEvent: game.events[game.events.length - 1],
      recentEvents: game.events,
      saidIds: game.save.said,
      offerHint: offer,
      quiet: game.save.settings.weiQuiet,
      knownFacts: [],
      online: game.save.settings.onlineCompanion,
    });
    if (!line) return;
    if (line.id.startsWith('h-') || line.id.startsWith('camp-')) remember(line.id);
    ui.caption(line.text, line.echo);
    if (!line.echo) audio.sfx('talk');
  }
}
