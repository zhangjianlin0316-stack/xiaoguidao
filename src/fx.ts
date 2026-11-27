import Phaser from 'phaser';
import { game } from './state';

export interface Clouds {
  update(time: number, pointerX: number): void;
  destroy(): void;
}

export function makeClouds(scene: Phaser.Scene, count = 4): Clouds {
  const items: { img: Phaser.GameObjects.Image; speed: number; depth: number; baseY: number }[] = [];
  for (let i = 0; i < count; i++) {
    const img = scene.add.image(0, 0, 'cloud').setAlpha(0.75 - i * 0.08).setDepth(2);
    img.setScale(0.5 + (i % 3) * 0.18);
    items.push({ img, speed: 6 + i * 4, depth: 8 + i * 10, baseY: 40 + (i % 3) * 36 });
  }
  return {
    update(time, pointerX) {
      const w = scene.scale.width;
      const drift = ((pointerX - w / 2) / w) * 24;
      items.forEach((c, i) => {
        const span = w + 400;
        const x = ((time * 0.012 * c.speed + i * 220) % span) - 200;
        c.img.setPosition(x + drift * (i + 1) * 0.15, c.baseY);
      });
    },
    destroy() {
      items.forEach((c) => {
        if (c.img.scene) c.img.destroy();
      });
    },
  };
}

export interface Motes {
  update(dt: number, wind: number): void;
  burst(x: number, y: number, tint: number, n?: number): void;
  destroy(): void;
}

export function makeMotes(scene: Phaser.Scene, parent: Phaser.GameObjects.Container | null, leaf = true): Motes {
  const group: { img: Phaser.GameObjects.Image; vx: number; vy: number; life: number; max: number }[] = [];
  const spawn = (x: number, y: number, tint: number, vx: number, vy: number, life: number, key = 'leaf') => {
    const img = parent ? parent.scene.add.image(x, y, key) : scene.add.image(x, y, key);
    if (parent) parent.add(img);
    img.setTint(tint);
    img.setScale(key === 'spark' ? 0.8 : 0.7);
    group.push({ img, vx, vy, life, max: life });
  };
  let acc = 0;
  return {
    update(dt, wind) {
      const reduce = game.save.settings.reduceMotion;
      acc += dt;
      const every = reduce ? 1400 : 520;
      if (leaf && acc > every) {
        acc = 0;
        const w = parent ? 1600 : scene.scale.width;
        spawn(Math.random() * w, parent ? 80 : -10, 0xffffff, 12 + wind * 30, 18 + Math.random() * 20, 6000);
      }
      for (let i = group.length - 1; i >= 0; i--) {
        const m = group[i];
        m.life -= dt;
        m.img.x += (m.vx * dt) / 1000;
        m.img.y += (m.vy * dt) / 1000;
        m.img.rotation += dt * 0.001;
        m.img.alpha = Math.max(0, m.life / m.max);
        if (m.life <= 0) {
          m.img.destroy();
          group.splice(i, 1);
        }
      }
    },
    burst(x, y, tint, n = 8) {
      const count = game.save.settings.reduceMotion ? 3 : n;
      for (let i = 0; i < count; i++) {
        const a = -Math.PI * 0.1 - Math.random() * Math.PI;
        const sp = 40 + Math.random() * 80;
        spawn(x, y, tint, Math.cos(a) * sp, Math.sin(a) * sp, 500 + Math.random() * 300, 'spark');
      }
    },
    destroy() {
      group.forEach((m) => {
        if (m.img.scene) m.img.destroy();
      });
      group.length = 0;
    },
  };
}

export interface Fireflies {
  update(time: number): void;
  destroy(): void;
}

export function makeFireflies(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container | null,
  spots: Array<{ x: number; y: number }>,
): Fireflies {
  const flies = spots.map((s, i) => {
    const img = scene.add.image(s.x, s.y, 'glow').setTint(0xe7ff9a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.35);
    if (parent) parent.add(img);
    return { img, x: s.x, y: s.y, p: i * 1.7 };
  });
  return {
    update(time) {
      for (const f of flies) {
        f.img.x = f.x + Math.cos(time / 700 + f.p) * 18;
        f.img.y = f.y + Math.sin(time / 900 + f.p) * 12;
        f.img.alpha = 0.35 + Math.sin(time / 180 + f.p) * 0.35;
      }
    },
    destroy() {
      flies.forEach((f) => {
        if (f.img.scene) f.img.destroy();
      });
    },
  };
}
