import Phaser from 'phaser';
import { makeRig, type Rig } from '../actors';
import { audio } from '../audio';
import { childHasIdea, companion, type CompanionContext, type TalkReason } from '../companion';
import { FACTS } from '../copy';
import { makeFireflies, makeMotes, type Fireflies, type Motes } from '../fx';
import { forest as L, SH, SW } from '../layouts';
import {
  fastenSign,
  forestDone,
  hearKeeper,
  hearSquirrel,
  isKnocking,
  lookBranch,
  lookSign,
  noteObservation,
  toggleFan,
  toggleWindow,
  type ForestPuzzle,
} from '../puzzles';
import { noteOnce, syncBackdrop, travel, tween } from '../sceneKit';
import { game, persist, pushEvent, remember, setScene } from '../state';
import { nearest, StageView } from '../stage';
import { ui } from '../ui';

export class ForestScene extends Phaser.Scene {
  private back: Phaser.GameObjects.Image | null = null;
  private stage!: StageView;
  private hero!: Rig;
  private parentRig!: Rig;
  private wei!: Rig;
  private squirrel!: Phaser.GameObjects.Image;
  private keeper!: Rig;
  private cabin!: Phaser.GameObjects.Image;
  private windowGlow!: Phaser.GameObjects.Image;
  private sign!: Phaser.GameObjects.Image;
  private branch!: Phaser.GameObjects.Image;
  private fan!: Phaser.GameObjects.Image;
  private pulse!: Phaser.GameObjects.Image;
  private motes!: Motes;
  private flies!: Fireflies;
  private busy = false;
  private lastInteract = 0;
  private vignette = false;

  constructor() {
    super('forest');
  }

  create(): void {
    if (!game.save.settings.sampleBoth && game.save.valley.status !== 'complete' && game.save.forest.status === 'locked') {
      travel(this, 'camp', '营地', '森林还没开门');
      return;
    }
    setScene('forest');
    if (game.save.forest.status === 'locked' || game.save.forest.status === 'available') game.save.forest.status = 'active';
    audio.ambient('forest');
    audio.unlock();
    this.cameras.main.setBackgroundColor('#e7b48a');
    this.stage = new StageView(this, SW, SH);
    this.stage.root.setDepth(5);
    this.stage.root.add(this.add.image(0, 0, 'board-forest').setOrigin(0, 0));
    this.cabin = this.add.image(250, 430, 'window-frame').setScale(0.9);
    this.windowGlow = this.add.image(250, 420, 'glow').setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
    this.sign = this.add.image(340, 470, 'sign').setScale(0.7);
    this.branch = this.add.image(430, 300, 'leaf').setScale(2.2);
    this.fan = this.add.image(560, 560, 'fan').setScale(0.6);
    this.pulse = this.add.image(340, 450, 'ring').setTint(0xffe08a).setVisible(false);
    this.squirrel = this.add.image(700, 560, 'squirrel').setScale(0.55);
    this.keeper = makeRig(this, 'elder', 0.3);
    this.keeper.root.setPosition(150, 560);
    this.hero = makeRig(this, 'child', 0.32);
    this.parentRig = makeRig(this, 'parent', 0.38);
    this.wei = makeRig(this, 'wei', 0.26);
    this.stage.root.add([
      this.cabin,
      this.windowGlow,
      this.branch,
      this.sign,
      this.pulse,
      this.fan,
      this.squirrel,
      this.keeper.root,
      this.hero.root,
      this.parentRig.root,
      this.wei.root,
    ]);
    this.flies = makeFireflies(this, this.stage.root, [
      { x: 180, y: 180 },
      { x: 900, y: 160 },
      { x: 1280, y: 200 },
    ]);
    this.motes = makeMotes(this, this.stage.root, true);
    this.layout();
    this.stage.centerOn(480);
    if (!this.vignette) {
      this.cameras.main.postFX?.addVignette(0.5, 0.45, 0.8, 0.22);
      this.vignette = true;
    }
    this.stage.onTap = (x, y) => this.onTap(x, y);
    ui.playMode(true);
    ui.setHandlers({
      onTray: (id) => this.onTray(id),
      onTest: () => this.tryFinish(),
      onBack: () => travel(this, 'camp', '营地', '回来了'),
      onHost: () => this.placeActors(),
      onPan: (dir) => this.stage.nudge(dir * 160),
      onReplay: () => ui.caption(game.lastLine, false, 'record'),
      onDemo: () => this.demo(),
    });
    this.expose();
    this.refresh();
    this.placeActors();
    noteOnce();
    this.lastInteract = this.time.now;
    const p = this.pz();
    this.speak(
      'arrive',
      p.wind === 'breeze'
        ? '驿站要开窗透气。窗外有「嗒、嗒」。松鼠觉得有人在敲。'
        : '风停了，嗒嗒也停了。松鼠说刚才有人敲过窗。',
    );
    this.cameras.main.fadeIn(360, 40, 28, 20);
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
      this.flies.destroy();
      this.motes.destroy();
    });
  }

  update(time: number, delta: number): void {
    for (const rig of [this.hero, this.parentRig, this.wei, this.keeper]) rig.update(time);
    this.flies.update(time);
    const knocking = isKnocking(this.pz());
    this.motes.update(delta, knocking || this.pz().wind === 'breeze' ? 1 : 0.15);
    this.branch.angle = Math.sin(time / 280) * (this.pz().wind === 'breeze' || this.pz().fanOn ? 10 : 2);
    this.sign.angle = this.pz().signFixed ? 0 : Math.sin(time / 180) * (knocking ? 8 : 2);
    this.fan.rotation += this.pz().fanOn ? 0.15 : 0;
    this.pulse.setVisible(knocking);
    if (knocking) {
      this.pulse.setScale(0.8 + Math.sin(time / 120) * 0.25);
      this.pulse.setAlpha(0.45 + Math.sin(time / 120) * 0.4);
      if (!game.save.settings.muted && Math.floor(time / 420) !== Math.floor((time - delta) / 420)) audio.sfx('knock');
    }
    this.windowGlow.setAlpha(this.pz().windowOpen ? 0.85 : 0.25);
  }

  private layout = (): void => {
    this.back = syncBackdrop(this, 'forest', this.back);
    this.stage.layout(78, 168);
  };

  private pz(): ForestPuzzle {
    return game.save.forest.puzzle;
  }

  private commit(next: ForestPuzzle, detail: string): void {
    game.save.forest.puzzle = next;
    persist();
    pushEvent(detail, detail);
    this.lastInteract = this.time.now;
    this.refresh();
    this.speak('action');
  }

  private onTray(id: string): void {
    if (this.busy || ui.isBlocked()) return;
    const p = this.pz();
    if (id === 'window') this.commit(toggleWindow(p), 'window');
    else if (id === 'branch') {
      const looked = lookBranch(p);
      this.commit(noteObservation(looked.next), 'branch');
      this.speak('inspect', looked.note);
    } else if (id === 'sign') {
      const looked = lookSign(p);
      this.commit(noteObservation(looked.next), 'boardsign');
      this.speak('inspect', looked.note);
      this.showVibration(looked.note);
    } else if (id === 'fasten') this.commit(fastenSign(p, !p.signFixed), 'sign');
    else if (id === 'fan') this.commit(toggleFan(p), 'fan');
    else if (id === 'squirrel') this.askSquirrel();
    else if (id === 'keeper') this.askKeeper();
  }

  private onTap(x: number, y: number): void {
    if (this.busy || ui.isBlocked()) return;
    const hit = nearest(x, y, [
      { id: 'window', x: 250, y: 430, r: 80 },
      { id: 'sign', x: this.sign.x, y: this.sign.y, r: 50 },
      { id: 'branch', x: this.branch.x, y: this.branch.y, r: 50 },
      { id: 'fan', x: this.fan.x, y: this.fan.y, r: 50 },
      { id: 'squirrel', x: this.squirrel.x, y: this.squirrel.y, r: 60 },
      { id: 'keeper', x: 150, y: 540, r: 60 },
    ]);
    if (!hit) return;
    if (hit.id === 'squirrel') this.askSquirrel();
    else if (hit.id === 'keeper') this.askKeeper();
    else this.onTray(hit.id === 'window' ? 'window' : hit.id);
  }

  private askSquirrel(): void {
    this.commit(hearSquirrel(this.pz()), 'squirrel');
    ui.card({
      kicker: '松鼠 · 他的猜测',
      title: '我听见有人敲',
      body: FACTS['squirrel-guess'],
      buttons: [
        { label: '重听', onClick: () => audio.sfx('talk') },
        { label: '我去看看', primary: true, onClick: () => ui.closeCard() },
      ],
    });
  }

  private askKeeper(): void {
    this.commit(hearKeeper(this.pz()), 'keeper');
    ui.card({
      kicker: '站长 · 她看见的',
      title: '木牌在晃',
      body: FACTS['keeper-saw-sign'],
      buttons: [
        { label: '重听', onClick: () => audio.sfx('talk') },
        { label: '去看木牌', primary: true, onClick: () => { ui.closeCard(); this.onTray('sign'); } },
      ],
    });
  }

  private showVibration(note: string): void {
    const muted = game.save.settings.muted || game.save.settings.sfx <= 0;
    ui.card({
      kicker: muted ? '静音也能看' : '窗边',
      title: isKnocking(this.pz()) ? '嗒、嗒' : '现在没有敲',
      body: muted ? `${note} 木牌旁边的光圈会跟着振动，不依赖声音。` : note,
      buttons: [{ label: '知道了', primary: true, testid: 'knock-ok', onClick: () => ui.closeCard() }],
    });
  }

  private tryFinish(): void {
    const p = this.pz();
    if (!forestDone(p)) {
      const note = !p.windowOpen
        ? '窗还关着。驿站需要透气。'
        : isKnocking(p)
          ? '窗开了，嗒嗒还在。'
          : '还可以再看一看是什么在动。';
      if (isKnocking(p)) game.save.forest.puzzle = { ...p, failedOnce: true };
      persist();
      this.speak('result', note);
      ui.card({
        kicker: '这次看到的',
        title: '还没安顿好',
        body: note,
        buttons: [{ label: '我再改改', primary: true, testid: 'result-next', onClick: () => ui.closeCard() }],
      });
      return;
    }
    game.save.forest.status = 'complete';
    game.save.forest.tries += 1;
    game.save.lastDiscovery = '敲窗的不是人。松动的木牌被风碰到窗框，固定之后，窗可以开着透气。';
    game.save.forest.trials = [game.save.lastDiscovery, ...game.save.forest.trials].slice(0, 8);
    persist();
    audio.sfx('success');
    this.speak('result', game.save.lastDiscovery);
    ui.card({
      kicker: '查清了',
      title: '夜里的敲窗声',
      body: `${game.save.lastDiscovery} 要不要把这一件讲给家长听？`,
      buttons: [
        {
          label: '讲给家长',
          primary: true,
          testid: 'result-next',
          onClick: () => {
            game.save.sharedWithParent = true;
            game.pendingPraise = 'forest';
            persist();
            ui.closeCard();
            travel(this, 'camp', '营地', '敲窗声');
          },
        },
        {
          label: '自己留着',
          onClick: () => {
            game.save.sharedWithParent = false;
            game.pendingPraise = 'forest';
            persist();
            ui.closeCard();
            travel(this, 'camp', '营地', '敲窗声');
          },
        },
      ],
    });
  }

  private demo(): void {
    void tween(this, this.sign, { angle: 10 }, 180).then(() => {
      this.sign.angle = 0;
    });
    this.speak('inspect', '我把木牌晃动的样子再演一次。没有替你把它固定住。');
  }

  private refresh(): void {
    const p = this.pz();
    const knock = isKnocking(p);
    ui.setHud(
      '森林 · 夜里的敲窗声',
      forestDone(p) ? '窗开着，敲声停了' : '驿站要开窗透气。先弄清嗒嗒是谁弄出来的。',
      `${p.wind === 'breeze' ? '有风' : '风停了'} · 窗${p.windowOpen ? '开' : '关'} · 木牌${p.signFixed ? '固定' : '松动'} · ${knock ? '正在嗒嗒' : '没有敲声'}`,
      true,
    );
    ui.setTray(
      [
        { id: 'window', label: p.windowOpen ? '关窗' : '开窗', icon: 'glow' },
        { id: 'branch', label: '看树枝', icon: 'leaf' },
        { id: 'sign', label: '看木牌', icon: 'sign' },
        { id: 'fasten', label: p.signFixed ? '松开木牌' : '固定木牌', icon: 'sign' },
        { id: 'fan', label: p.fanOn ? '停下风扇' : '摇风扇', icon: 'fan' },
        { id: 'squirrel', label: '问松鼠', icon: 'squirrel' },
        { id: 'keeper', label: '问站长', icon: 'elder' },
      ],
      game.save.settings.muted ? '静音时看木牌旁的光圈，嗒嗒会跟着亮。' : '点一下就行，不用拖。',
      '看看安顿好了吗',
    );
  }

  private placeActors(): void {
    this.parentRig.show(game.save.metParent);
    this.hero.root.setPosition(L.heroX, 640);
    this.parentRig.root.setPosition(L.heroX + 70, 640);
    this.wei.root.setPosition(80, 480);
  }

  private idle(): void {
    if (this.busy || ui.isBlocked() || game.save.settings.weiQuiet) return;
    const p = this.pz();
    const offer = p.failedOnce && !p.signFixed
      ? { id: 'f-factor', text: '刚才那一下，嗒嗒还在。要不要换一个正在动的东西再试？' }
      : p.windowOpen && isKnocking(p)
        ? { id: 'f-still', text: '窗开着，声音还在。除了窗，还有什么在动？' }
        : undefined;
    this.speak('idle', '', offer);
  }

  private speak(reason: TalkReason, situation = '', offer?: { id: string; text: string }): void {
    const ctx: CompanionContext = {
      scene: 'forest',
      host: game.save.host,
      scaffold: game.save.settings.scaffold,
      reason,
      childHasIdea: childHasIdea(game.events, false),
      afterFailure: this.pz().failedOnce,
      idleMs: this.time.now - this.lastInteract,
      situation,
      lastEvent: game.events[game.events.length - 1],
      recentEvents: game.events,
      saidIds: game.save.said,
      offerHint: offer,
      quiet: game.save.settings.weiQuiet,
      knownFacts: [...this.pz().evidence, ...(this.pz().sawSign ? ['saw-sign'] : [])],
      online: game.save.settings.onlineCompanion,
    };
    const line = companion().next(ctx);
    if (!line) return;
    if (line.id.startsWith('f-')) remember(line.id);
    game.lastLine = line.text;
    const state = game.save.settings.weiQuiet ? 'quiet' : reason === 'result' ? 'record' : line.mood === 'wonder' ? 'wonder' : 'listen';
    ui.caption(line.text, line.echo, state);
    if (!line.echo && !game.save.settings.weiQuiet) audio.sfx('talk');
  }

  private onKey(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') {
      ui.closeCard();
      return;
    }
    if (ui.isBlocked()) return;
    const map: Record<string, string> = {
      Digit1: 'window',
      Digit2: 'branch',
      Digit3: 'sign',
      Digit4: 'fasten',
      Digit5: 'fan',
    };
    if (map[ev.code]) this.onTray(map[ev.code]);
    if (ev.code === 'Space') {
      ev.preventDefault();
      this.tryFinish();
    }
  }

  private expose(): void {
    const host = window as Window & { __xiao?: Record<string, unknown> };
    host.__xiao = {
      key: 'forest',
      place: (id: string) => this.onTray(id),
      test: () => this.tryFinish(),
      knock: () => isKnocking(this.pz()),
    };
  }
}
