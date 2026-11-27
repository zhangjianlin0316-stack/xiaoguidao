import Phaser from 'phaser';
import { makeRig, type Rig } from '../actors';
import { audio } from '../audio';
import { makeClouds, makeFireflies, type Clouds, type Fireflies } from '../fx';
import { game, label, persist, resetProgress } from '../state';
import { noteOnce, syncBackdrop, travel } from '../sceneKit';
import { ui } from '../ui';

export class TitleScene extends Phaser.Scene {
  private back: Phaser.GameObjects.Image | null = null;
  private hero!: Rig;
  private wei!: Rig;
  private clouds!: Clouds;
  private flies!: Fireflies;
  private birds: Phaser.GameObjects.Image[] = [];
  private vignette = false;

  constructor() {
    super('title');
  }

  create(): void {
    audio.ambient('title');
    this.cameras.main.setBackgroundColor('#f6a36b');
    this.hero = makeRig(this, 'child', 0.42);
    this.wei = makeRig(this, 'wei', 0.34);
    this.hero.root.setDepth(3);
    this.wei.root.setDepth(3);
    this.clouds = makeClouds(this, 4);
    this.flies = makeFireflies(this, null, [
      { x: 80, y: 120 },
      { x: 140, y: 180 },
      { x: 200, y: 90 },
    ]);
    for (let i = 0; i < 3; i++) this.birds.push(this.add.image(0, 0, 'bird').setDepth(2));
    this.layout();
    if (!this.vignette) {
      this.cameras.main.postFX?.addVignette(0.5, 0.55, 0.86, 0.18);
      this.vignette = true;
    }
    ui.showTitle({
      canContinue: game.save.hasPlayed,
      resume: label(),
      note: game.recoveryNote ?? game.crashNote,
      onContinue: () => {
        game.recoveryNote = null;
        game.crashNote = null;
        const key = game.save.scene === 'valley' || game.save.scene === 'forest' ? game.save.scene : 'camp';
        const title = key === 'valley' ? '河谷' : key === 'forest' ? '森林' : '营地';
        travel(this, key, title, '上次在这里');
      },
      onStart: () => this.begin(false),
      onNew: () => this.begin(true),
    });
    noteOnce();
    this.cameras.main.fadeIn(420, 243, 164, 106);
    this.scale.on('resize', this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off('resize', this.layout, this);
      this.clouds.destroy();
      this.flies.destroy();
    });
  }

  update(time: number): void {
    this.hero.update(time);
    this.wei.update(time);
    this.clouds.update(time, this.input.activePointer.x);
    this.flies.update(time);
    const w = this.scale.width;
    this.birds.forEach((b, i) => {
      const span = w + 80;
      b.setPosition(((time * 0.02 * (i + 1) + i * 180) % span) - 40, 70 + i * 28);
      b.setTexture(Math.floor(time / 280 + i) % 2 ? 'bird-2' : 'bird');
    });
  }

  private begin(fresh: boolean): void {
    game.recoveryNote = null;
    game.crashNote = null;
    const go = () => {
      if (fresh) resetProgress();
      this.pickPack();
    };
    if (game.save.settings.introSeen && !fresh) {
      travel(this, 'camp', '营地', '石奶奶在等我们');
      return;
    }
    ui.card({
      kicker: '可以跳过',
      title: '集市快到了',
      body: '河对岸在等三箱果子。桥头的河狸说，今早有车从这儿过去了。',
      buttons: [
        { label: '跳过', testid: 'skip-intro', onClick: () => { game.save.settings.introSeen = true; persist(); go(); } },
        { label: '听完了', primary: true, testid: 'heard-intro', onClick: () => { game.save.settings.introSeen = true; persist(); go(); } },
      ],
    });
  }

  private pickPack(): void {
    const choose = (id: 'leaf' | 'dot' | 'stripe') => {
      game.save.settings.backpack = id;
      game.save.settings.introSeen = true;
      persist();
      travel(this, 'camp', '营地', '桥头在等我们');
    };
    ui.card({
      kicker: '小龟的背包',
      title: '选一个图案',
      body: '选好就开始。图案只是装饰，三条路都走得通。',
      buttons: [
        { label: '叶子', primary: true, testid: 'pack-leaf', onClick: () => choose('leaf') },
        { label: '波点', onClick: () => choose('dot') },
        { label: '条纹', onClick: () => choose('stripe') },
      ],
    });
  }

  private layout = (): void => {
    this.back = syncBackdrop(this, 'title', this.back);
    const w = this.scale.width;
    const h = this.scale.height;
    const y = h * (h > w ? 0.72 : 0.78);
    const s = Phaser.Math.Clamp(Math.min(w, 1400) / 1400, 0.48, 1);
    this.hero.root.setPosition(w * 0.4, y);
    this.hero.setScale(0.46 * s);
    this.hero.face(1);
    this.wei.root.setPosition(w * 0.52, y - 16);
    this.wei.setScale(0.38 * s);
  };
}
