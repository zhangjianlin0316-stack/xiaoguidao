import Phaser from 'phaser';

export interface Rig {
  root: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  face(dir: -1 | 1): void;
  setScale(next: number): void;
  setWalking(on: boolean): void;
  update(time: number): void;
  celebrate(): void;
  show(on: boolean): void;
}

export function makeRig(
  scene: Phaser.Scene,
  who: 'child' | 'parent' | 'elder' | 'lamp' | 'wei',
  scale = 0.4,
): Rig {
  const root = scene.add.container(0, 0);
  const shadow = scene.add.image(0, 8, 'shadow').setAlpha(0.55);
  const idleKey = who === 'wei' ? 'wei' : `turtle-${who}`;
  const stepKey = who === 'wei' ? 'wei-step' : `turtle-${who}-step`;
  const shutKey = who === 'wei' ? 'wei-shut' : `turtle-${who}-shut`;
  const sprite = scene.add.image(0, 0, idleKey).setOrigin(who === 'wei' ? 0.5 : 0.5, who === 'wei' ? 0.86 : 0.9);
  root.add([shadow, sprite]);
  if (who === 'wei') {
    const glow = scene.add.image(0, -20, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(0xd8ff8a).setScale(1.6).setAlpha(0.85);
    root.addAt(glow, 0);
  }
  let base = Math.abs(scale);
  root.setScale(base);
  let walking = false;
  let dir: -1 | 1 = 1;
  let lastStep = 0;
  let stepped = false;
  let blinkAt = 400 + Math.random() * 2000;
  let shutting = false;

  const applyScale = () => {
    root.scaleX = dir * base;
    root.scaleY = base;
  };

  return {
    root,
    sprite,
    face(next) {
      dir = next;
      applyScale();
    },
    setWalking(on) {
      walking = on;
      if (!on && !shutting) sprite.setTexture(idleKey);
    },
    update(time) {
      const bob = Math.sin(time / (walking ? 110 : 560)) * (walking ? 4 : 2.2);
      sprite.y = bob;
      shadow.scaleX = 1 + Math.sin(time / 560) * 0.04;
      if (walking && time - lastStep > 170) {
        stepped = !stepped;
        sprite.setTexture(stepped ? stepKey : idleKey);
        lastStep = time;
      } else if (!walking && !shutting && time > blinkAt) {
        shutting = true;
        sprite.setTexture(shutKey);
        scene.time.delayedCall(130, () => {
          shutting = false;
          if (!walking) sprite.setTexture(idleKey);
          blinkAt = time + 2600 + Math.random() * 2200;
        });
      }
    },
    setScale(next: number) {
      base = Math.abs(next);
      applyScale();
    },
    celebrate() {
      scene.tweens.add({
        targets: root,
        scaleY: base * 1.08,
        yoyo: true,
        duration: 180,
        repeat: 2,
        onUpdate: () => {
          root.scaleX = dir * Math.abs(root.scaleY);
        },
      });
    },
    show(on) {
      root.setVisible(on);
    },
  };
}
