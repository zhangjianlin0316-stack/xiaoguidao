import Phaser from 'phaser';
import { paintBackdrop, type BackdropKind } from './art';
import { game } from './state';
import { ui } from './ui';

export function syncBackdrop(
  scene: Phaser.Scene,
  kind: BackdropKind,
  image: Phaser.GameObjects.Image | null,
): Phaser.GameObjects.Image {
  const w = Math.max(2, Math.floor(scene.scale.width));
  const h = Math.max(2, Math.floor(scene.scale.height));
  const painted = paintBackdrop(kind, w, h);
  const key = `bg-live-${scene.scene.key}`;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  scene.textures.addCanvas(key, painted);
  const alive = image && image.active && image.scene ? image : null;
  const img = alive ?? scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(0);
  img.setTexture(key);
  img.setOrigin(0, 0);
  img.setDisplaySize(w, h);
  img.setPosition(0, 0);
  return img;
}

export function travel(scene: Phaser.Scene, key: string, title: string, sub: string): void {
  ui.closeCard();
  ui.flash(title, sub);
  scene.cameras.main.fadeOut(300, 16, 24, 32);
  scene.time.delayedCall(280, () => {
    if (scene.scene.isActive()) scene.scene.start(key);
  });
}

export function motion(ms: number): number {
  return game.save.settings.reduceMotion ? Math.min(ms, 180) : ms;
}

export function tween(
  scene: Phaser.Scene,
  targets: object | object[],
  props: Record<string, number | string>,
  duration: number,
): Promise<void> {
  return new Promise((resolve) => {
    if (!scene.scene.isActive()) {
      resolve();
      return;
    }
    scene.tweens.add({
      targets,
      ...props,
      duration: motion(duration),
      ease: 'Sine.easeInOut',
      onComplete: () => resolve(),
    });
  });
}

export function noteOnce(): void {
  if (game.recoveryNote) {
    ui.toast(game.recoveryNote);
    game.recoveryNote = null;
  }
  if (game.crashNote) {
    ui.toast(game.crashNote);
    game.crashNote = null;
  }
  if (game.memoryOnly) {
    ui.toast('这台浏览器可能记不住下次的进度，这次仍可以玩。');
    game.memoryOnly = false;
  }
}
