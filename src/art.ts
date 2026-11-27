import Phaser from 'phaser';
import { forest, SH, SW, valley } from './layouts';

export const icons: Record<string, string> = {};

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shade(hex: string, amt: number, a = 1): string {
  const n = hex.replace('#', '');
  const r = clamp255(parseInt(n.slice(0, 2), 16) + amt);
  const g = clamp255(parseInt(n.slice(2, 4), 16) + amt);
  const b = clamp255(parseInt(n.slice(4, 6), 16) + amt);
  return `rgba(${r},${g},${b},${a})`;
}

function clamp255(n: number): number {
  return Math.max(0, Math.min(255, n));
}

function canvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  draw(ctx);
  return c;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hill(ctx: CanvasRenderingContext2D, w: number, base: number, color: string, pts: Array<[number, number]>): void {
  ctx.beginPath();
  ctx.moveTo(0, base);
  ctx.lineTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    ctx.quadraticCurveTo(a[0], a[1], mx, my);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
  ctx.lineTo(w, base);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function tree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  leaf: string,
  trunk: string,
): void {
  ctx.fillStyle = trunk;
  ctx.beginPath();
  ctx.moveTo(x - h * 0.045, y);
  ctx.lineTo(x + h * 0.045, y);
  ctx.lineTo(x + h * 0.02, y - h * 0.42);
  ctx.lineTo(x - h * 0.02, y - h * 0.42);
  ctx.fill();
  const blobs: Array<[number, number, number, number, number]> = [
    [-0.22, -0.52, 0.26, 0.2, -16],
    [0.24, -0.5, 0.28, 0.21, -8],
    [0, -0.64, 0.36, 0.28, 0],
    [0.02, -0.84, 0.22, 0.18, 18],
  ];
  for (const b of blobs) {
    ctx.fillStyle = shade(leaf, b[4]);
    ctx.beginPath();
    ctx.ellipse(x + h * b[0], y + h * b[1], h * b[2], h * b[3], 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(x - h * 0.08, y - h * 0.78, h * 0.11, h * 0.055, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

function flower(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, petal: string, center: string): void {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - 0.4;
    ctx.fillStyle = i % 2 ? shade(petal, 12) : petal;
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.52, r * 0.3, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function specks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  color: string,
  n: number,
): void {
  const rand = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.2 + rand() * 0.45;
    ctx.beginPath();
    ctx.ellipse(x + rand() * w, y + rand() * h, 1.5 + rand() * 3.5, 1 + rand() * 2, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function wood(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, base: string, r = 8): void {
  roundRect(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, shade(base, 36));
  g.addColorStop(0.4, base);
  g.addColorStop(1, shade(base, -28));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.strokeStyle = shade(base, -40, 0.4);
  ctx.lineWidth = 1;
  const rand = mulberry32(Math.floor(x * 3 + y * 7 + w));
  for (let i = 0; i < 4; i++) {
    const yy = y + 4 + rand() * (h - 8);
    ctx.beginPath();
    ctx.moveTo(x + 3, yy);
    ctx.bezierCurveTo(x + w * 0.35, yy + (rand() - 0.5) * 4, x + w * 0.7, yy + (rand() - 0.5) * 4, x + w - 3, yy);
    ctx.stroke();
  }
  ctx.restore();
}

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, shut: boolean): void {
  if (shut) {
    ctx.strokeStyle = '#5c4638';
    ctx.lineWidth = Math.max(2, s * 0.35);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, s * 0.85, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.ellipse(x, y, s * 1.05, s * 1.25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c241c';
  ctx.beginPath();
  ctx.arc(x + s * 0.18, y + s * 0.12, s * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x - s * 0.12, y - s * 0.32, s * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

interface Look {
  shell: string;
  skin: string;
  belly: string;
  accent: string;
  kind: 'scarf' | 'shawl' | 'lantern';
  glasses: boolean;
}

function capsule(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, r: number, color: string): void {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI / 2, -Math.PI / 2, true);
  ctx.arc(len, 0, r * 1.15, -Math.PI / 2, Math.PI / 2, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTurtle(look: Look, pose: 'idle' | 'step' | 'shut'): HTMLCanvasElement {
  return canvas(520, 560, (ctx) => {
    const step = pose === 'step';
    const shut = pose === 'shut';
    const skin = look.skin;
    const foot = shade(skin, -22);
    const backX = step ? 168 : 188;
    const frontX = step ? 292 : 268;
    capsule(ctx, 196, 360, backX, 470, 20, shade(skin, -6));
    capsule(ctx, backX, 470, backX - 6, 492, 14, foot);
    capsule(ctx, 250, 368, frontX, 478, 20, skin);
    capsule(ctx, frontX, 478, frontX + 8, 498, 14, foot);
    ctx.fillStyle = shade(look.shell, -28);
    ctx.beginPath();
    ctx.ellipse(150, 330, 22, 14, -0.8, 0, Math.PI * 2);
    ctx.fill();
    const sg = ctx.createRadialGradient(200, 250, 16, 230, 320, 150);
    sg.addColorStop(0, shade(look.shell, 48));
    sg.addColorStop(0.5, look.shell);
    sg.addColorStop(1, shade(look.shell, -34));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(214, 318, 108, 86, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(214, 318);
    ctx.rotate(-0.15);
    ctx.strokeStyle = shade(look.shell, -40, 0.45);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 4, 48, 40, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(190, 290, 62, 36, -0.6, Math.PI * 1.1, Math.PI * 1.75);
    ctx.stroke();
    ctx.fillStyle = look.belly;
    ctx.beginPath();
    ctx.ellipse(236, 360, 62, 46, 0.05, 0, Math.PI * 2);
    ctx.fill();
    if (look.kind === 'shawl') {
      ctx.fillStyle = look.accent;
      ctx.beginPath();
      ctx.ellipse(300, 300, 58, 34, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (look.kind === 'scarf') {
      ctx.fillStyle = look.accent;
      ctx.beginPath();
      ctx.moveTo(286, 250);
      ctx.quadraticCurveTo(340, 270, 318, 340);
      ctx.quadraticCurveTo(286, 300, 270, 250);
      ctx.fill();
    }
    const hg = ctx.createRadialGradient(300, 150, 10, 330, 190, 90);
    hg.addColorStop(0, shade(skin, 28));
    hg.addColorStop(1, skin);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(324, 196, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(232,120,120,0.45)';
    ctx.beginPath();
    ctx.ellipse(368, 214, 16, 10, 0.2, 0, Math.PI * 2);
    ctx.ellipse(286, 210, 12, 8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    eye(ctx, 352, 184, 16, shut);
    eye(ctx, 300, 180, 12, shut);
    ctx.strokeStyle = '#6a4a3a';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(336, 214, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    if (look.glasses) {
      ctx.strokeStyle = '#5c4634';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(300, 182, 20, 0, Math.PI * 2);
      ctx.arc(354, 186, 22, 0, Math.PI * 2);
      ctx.moveTo(320, 182);
      ctx.lineTo(332, 184);
      ctx.stroke();
    }
    if (look.kind === 'lantern') {
      const lg = ctx.createRadialGradient(250, 250, 4, 250, 250, 36);
      lg.addColorStop(0, '#fff6c8');
      lg.addColorStop(0.45, '#ffd56a');
      lg.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(250, 250, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe7a0';
      roundRect(ctx, 236, 232, 28, 32, 8);
      ctx.fill();
      ctx.fillStyle = '#8a5a32';
      ctx.fillRect(246, 260, 8, 18);
    }
  });
}

function drawWei(pose: 'idle' | 'step' | 'shut'): HTMLCanvasElement {
  return canvas(320, 420, (ctx) => {
    const lift = pose === 'step' ? -10 : 0;
    const shut = pose === 'shut';
    ctx.fillStyle = '#7cbf6a';
    ctx.beginPath();
    ctx.ellipse(70, 250 + lift, 36, 16, -0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(250, 246 + lift, 34, 15, 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade('#7cbf6a', -20);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(86, 246);
    ctx.quadraticCurveTo(40, 230, 48, 210);
    ctx.moveTo(236, 240);
    ctx.quadraticCurveTo(286, 220, 274, 200);
    ctx.stroke();
    const g = ctx.createRadialGradient(140, 150, 10, 160, 210, 120);
    g.addColorStop(0, '#f4ffc8');
    g.addColorStop(0.45, '#c6ee78');
    g.addColorStop(1, '#67a84e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(160, 70);
    ctx.bezierCurveTo(250, 120, 246, 280, 160, 330);
    ctx.bezierCurveTo(74, 280, 70, 120, 160, 70);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(128, 150, 28, 46, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8ed36a';
    ctx.beginPath();
    ctx.ellipse(160, 78 + lift * 0.3, 22, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade('#5f9a48', -10);
    ctx.beginPath();
    ctx.moveTo(160, 50);
    ctx.lineTo(160, 104);
    ctx.stroke();
    eye(ctx, 136, 180, 10, shut);
    eye(ctx, 184, 180, 10, shut);
    ctx.fillStyle = 'rgba(240,150,160,0.55)';
    ctx.beginPath();
    ctx.ellipse(118, 204, 10, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(202, 204, 10, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d6a3a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(160, 206, 12, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  });
}

function plank(w: number, h: number, base: string, crack = false): HTMLCanvasElement {
  return canvas(w, h, (ctx) => {
    wood(ctx, 2, 2, w - 4, h - 4, base, 10);
    ctx.fillStyle = shade(base, -40, 0.8);
    ctx.beginPath();
    ctx.arc(16, h / 2, 3, 0, Math.PI * 2);
    ctx.arc(w - 16, h / 2, 3, 0, Math.PI * 2);
    ctx.fill();
    if (crack) {
      ctx.strokeStyle = 'rgba(40,20,10,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.42, 6);
      ctx.lineTo(w * 0.48, h * 0.45);
      ctx.lineTo(w * 0.4, h - 6);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,160,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(w * 0.45, 8);
      ctx.lineTo(w * 0.5, h * 0.5);
      ctx.lineTo(w * 0.43, h - 8);
      ctx.stroke();
    }
  });
}

function riverPath(ctx: CanvasRenderingContext2D): void {
  const top = valley.waterTop;
  ctx.beginPath();
  ctx.moveTo(390, top + 24);
  ctx.bezierCurveTo(460, top - 10, 620, top + 8, 800, top - 6);
  ctx.bezierCurveTo(980, top - 18, 1120, top + 10, 1240, top + 20);
  ctx.lineTo(1320, SH);
  ctx.lineTo(300, SH);
  ctx.closePath();
}

let built = false;

export function ensureTextures(scene: Phaser.Scene): void {
  if (built) return;
  built = true;
  const put = (key: string, c: HTMLCanvasElement, icon = false) => {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.addCanvas(key, c);
    if (icon) icons[key] = c.toDataURL('image/png');
  };
  const looks: Record<string, Look> = {
    child: { shell: '#3c9a86', skin: '#f6d7a8', belly: '#fff0d2', accent: '#e25d4a', kind: 'scarf', glasses: false },
    parent: { shell: '#2f6d4e', skin: '#e7c392', belly: '#f3e0c0', accent: '#e09a45', kind: 'scarf', glasses: false },
    elder: { shell: '#7d8c86', skin: '#f0d2b4', belly: '#f7e6cf', accent: '#e09aaa', kind: 'shawl', glasses: true },
    lamp: { shell: '#79b7c8', skin: '#f7e2bf', belly: '#fff6e4', accent: '#ffe7a0', kind: 'lantern', glasses: false },
  };
  for (const [name, look] of Object.entries(looks)) {
    put(`turtle-${name}`, drawTurtle(look, 'idle'));
    put(`turtle-${name}-step`, drawTurtle(look, 'step'));
    put(`turtle-${name}-shut`, drawTurtle(look, 'shut'));
  }
  put('wei', drawWei('idle'), true);
  put('wei-step', drawWei('step'));
  put('wei-shut', drawWei('shut'));
  put('plank-long', plank(360, 64, '#c4844a'), true);
  put('plank-short', plank(200, 64, '#d2a15c'), true);
  put('plank-crack', plank(360, 64, '#a86b3c', true));
  put(
    'plank-log',
    canvas(360, 78, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 78);
      g.addColorStop(0, '#d7b07a');
      g.addColorStop(0.5, '#a56b3c');
      g.addColorStop(1, '#6e4324');
      ctx.fillStyle = g;
      roundRect(ctx, 8, 8, 344, 62, 30);
      ctx.fill();
      ctx.strokeStyle = 'rgba(80,40,16,0.35)';
      ctx.lineWidth = 2;
      for (const x of [40, 110, 190, 270, 330]) {
        ctx.beginPath();
        ctx.arc(x, 39, 14, 0.2, Math.PI * 1.4);
        ctx.stroke();
      }
    }),
    true,
  );
  put(
    'stone',
    canvas(180, 130, (ctx) => {
      const g = ctx.createRadialGradient(70, 50, 10, 90, 70, 80);
      g.addColorStop(0, '#d7e0d4');
      g.addColorStop(0.5, '#8ea094');
      g.addColorStop(1, '#5d6b62');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(30, 80);
      ctx.bezierCurveTo(20, 30, 80, 10, 120, 28);
      ctx.bezierCurveTo(170, 40, 176, 90, 130, 112);
      ctx.bezierCurveTo(80, 130, 20, 120, 30, 80);
      ctx.fill();
      ctx.fillStyle = '#6f9a62';
      ctx.beginPath();
      ctx.ellipse(78, 48, 22, 10, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }),
    true,
  );
  put(
    'basket',
    canvas(140, 110, (ctx) => {
      wood(ctx, 18, 36, 104, 64, '#c48a48', 16);
      ctx.strokeStyle = '#8a5a2e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(28, 48);
      ctx.lineTo(112, 48);
      ctx.moveTo(36, 70);
      ctx.lineTo(104, 70);
      ctx.stroke();
      ctx.fillStyle = '#e25b45';
      ctx.beginPath();
      ctx.arc(48, 40, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0c84a';
      ctx.beginPath();
      ctx.arc(74, 34, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7cba5a';
      ctx.beginPath();
      ctx.arc(96, 44, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(44, 34, 4, 0, Math.PI * 2);
      ctx.fill();
    }),
    true,
  );
  put(
    'flower',
    canvas(160, 200, (ctx) => {
      ctx.strokeStyle = '#3e8a4c';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(80, 180);
      ctx.quadraticCurveTo(90, 120, 80, 70);
      ctx.stroke();
      ctx.fillStyle = '#6fbf62';
      ctx.beginPath();
      ctx.ellipse(58, 130, 18, 8, -0.8, 0, Math.PI * 2);
      ctx.ellipse(108, 116, 18, 8, 0.7, 0, Math.PI * 2);
      ctx.fill();
      flower(ctx, 80, 64, 28, '#f4e6ff', '#ffe08a');
    }),
    true,
  );
  put(
    'mushroom',
    canvas(150, 160, (ctx) => {
      ctx.fillStyle = '#f3e6cf';
      roundRect(ctx, 64, 78, 22, 58, 8);
      ctx.fill();
      const g = ctx.createRadialGradient(60, 60, 8, 75, 70, 60);
      g.addColorStop(0, '#e88a98');
      g.addColorStop(1, '#b8455c');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(75, 72, 52, 36, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#f7efe2';
      for (const [x, y, r] of [
        [52, 62, 7],
        [78, 48, 8],
        [98, 66, 6],
      ] as Array<[number, number, number]>) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
    true,
  );
  put(
    'screen',
    canvas(120, 200, (ctx) => {
      ctx.fillStyle = '#8a5a32';
      ctx.fillRect(16, 150, 10, 40);
      ctx.fillRect(94, 150, 10, 40);
      for (let i = 0; i < 5; i++) {
        ctx.strokeStyle = i % 2 ? '#c6d98a' : '#8fbf6a';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(28 + i * 16, 160);
        ctx.quadraticCurveTo(34 + i * 16, 80, 24 + i * 14, 24);
        ctx.stroke();
      }
      ctx.fillStyle = '#d7ec9a';
      ctx.beginPath();
      ctx.ellipse(60, 30, 34, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }),
    true,
  );
  put(
    'cart',
    canvas(320, 200, (ctx) => {
      wood(ctx, 36, 48, 230, 86, '#c47d3e', 16);
      ctx.fillStyle = '#f2e2c4';
      roundRect(ctx, 48, 58, 206, 28, 8);
      ctx.fill();
      ctx.fillStyle = '#8a5428';
      ctx.fillRect(250, 78, 48, 10);
      ctx.fillStyle = '#e25b45';
      ctx.beginPath();
      ctx.arc(90, 70, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0c84a';
      ctx.beginPath();
      ctx.arc(130, 62, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7cba5a';
      ctx.beginPath();
      ctx.arc(168, 70, 15, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
  put(
    'wheel',
    canvas(84, 84, (ctx) => {
      ctx.fillStyle = '#5c3a22';
      ctx.beginPath();
      ctx.arc(42, 42, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e6c48a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(42, 42, 22, 0, Math.PI * 2);
      ctx.moveTo(42, 14);
      ctx.lineTo(42, 70);
      ctx.moveTo(14, 42);
      ctx.lineTo(70, 42);
      ctx.stroke();
      ctx.fillStyle = '#f0d7a4';
      ctx.beginPath();
      ctx.arc(42, 42, 6, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
  put(
    'stall',
    canvas(280, 220, (ctx) => {
      ctx.fillStyle = '#8a5428';
      ctx.fillRect(36, 90, 14, 110);
      ctx.fillRect(220, 90, 14, 110);
      const aw = ctx.createLinearGradient(20, 40, 20, 110);
      aw.addColorStop(0, '#f7efe2');
      aw.addColorStop(1, '#e7c9a4');
      ctx.fillStyle = aw;
      ctx.beginPath();
      ctx.moveTo(20, 100);
      ctx.quadraticCurveTo(140, 20, 260, 100);
      ctx.lineTo(240, 112);
      ctx.quadraticCurveTo(140, 46, 40, 112);
      ctx.fill();
      ctx.fillStyle = '#e25d4a';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(48 + i * 40, 104);
        ctx.lineTo(68 + i * 40, 70 - (i % 2) * 8);
        ctx.lineTo(78 + i * 40, 104);
        ctx.fill();
      }
      wood(ctx, 24, 120, 232, 28, '#a86b3c', 6);
    }),
  );
  put(
    'tent',
    canvas(360, 280, (ctx) => {
      ctx.fillStyle = 'rgba(80,50,20,0.15)';
      ctx.beginPath();
      ctx.ellipse(180, 250, 120, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4efe4';
      ctx.beginPath();
      ctx.moveTo(40, 230);
      ctx.lineTo(180, 36);
      ctx.lineTo(320, 230);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e25d4a';
      ctx.beginPath();
      ctx.moveTo(92, 230);
      ctx.lineTo(180, 70);
      ctx.lineTo(210, 230);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a2a22';
      ctx.beginPath();
      ctx.moveTo(150, 230);
      ctx.quadraticCurveTo(180, 150, 214, 230);
      ctx.fill();
      ctx.fillStyle = '#f2c14b';
      ctx.beginPath();
      ctx.moveTo(180, 20);
      ctx.lineTo(188, 48);
      ctx.lineTo(172, 48);
      ctx.fill();
    }),
  );
  put(
    'table',
    canvas(300, 180, (ctx) => {
      wood(ctx, 20, 70, 260, 22, '#a86b3c', 6);
      ctx.fillStyle = '#6e4324';
      ctx.fillRect(40, 92, 12, 70);
      ctx.fillRect(248, 92, 12, 70);
      roundRect(ctx, 70, 24, 160, 70, 8);
      ctx.fillStyle = '#f4e2b8';
      ctx.fill();
      ctx.fillStyle = '#7eb8c9';
      ctx.beginPath();
      ctx.ellipse(130, 58, 36, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6eaa58';
      ctx.beginPath();
      ctx.ellipse(168, 62, 28, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e07a3d';
      ctx.beginPath();
      ctx.arc(118, 52, 5, 0, Math.PI * 2);
      ctx.arc(176, 66, 5, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
  put(
    'sign',
    canvas(150, 110, (ctx) => {
      ctx.fillStyle = '#6e4324';
      ctx.fillRect(70, 48, 10, 58);
      wood(ctx, 16, 12, 118, 52, '#e0b56a', 10);
    }),
  );
  for (let i = 0; i < 3; i++) {
    put(
      `flame-${i}`,
      canvas(80, 120, (ctx) => {
        const wob = (i - 1) * 8;
        const g = ctx.createLinearGradient(40, 100, 40, 10);
        g.addColorStop(0, 'rgba(255,90,40,0)');
        g.addColorStop(0.3, '#ff7a3c');
        g.addColorStop(0.7, '#ffd36a');
        g.addColorStop(1, '#fff6d0');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(40, 8);
        ctx.bezierCurveTo(70 + wob, 40, 68, 80, 40, 108);
        ctx.bezierCurveTo(12, 80, 8 + wob, 36, 40, 8);
        ctx.fill();
      }),
    );
  }
  put(
    'glow',
    canvas(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }),
  );
  put(
    'shadow',
    canvas(200, 60, (ctx) => {
      const g = ctx.createRadialGradient(100, 30, 8, 100, 30, 90);
      g.addColorStop(0, 'rgba(40,30,20,0.45)');
      g.addColorStop(1, 'rgba(40,30,20,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 200, 60);
    }),
  );
  put(
    'cloud',
    canvas(340, 160, (ctx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.ellipse(120, 90, 70, 40, 0, 0, Math.PI * 2);
      ctx.ellipse(180, 78, 86, 48, 0, 0, Math.PI * 2);
      ctx.ellipse(240, 96, 64, 34, 0, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
  put(
    'bird',
    canvas(64, 40, (ctx) => {
      ctx.strokeStyle = '#5c5148';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, 24);
      ctx.quadraticCurveTo(20, 8, 32, 20);
      ctx.quadraticCurveTo(46, 6, 60, 22);
      ctx.stroke();
    }),
  );
  put(
    'bird-2',
    canvas(64, 40, (ctx) => {
      ctx.strokeStyle = '#5c5148';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(4, 16);
      ctx.quadraticCurveTo(20, 28, 32, 16);
      ctx.quadraticCurveTo(46, 30, 60, 14);
      ctx.stroke();
    }),
  );
  put(
    'leaf',
    canvas(40, 24, (ctx) => {
      ctx.fillStyle = '#6aaa45';
      ctx.beginPath();
      ctx.ellipse(20, 12, 16, 7, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3e7a32';
      ctx.beginPath();
      ctx.moveTo(8, 14);
      ctx.lineTo(32, 10);
      ctx.stroke();
    }),
  );
  put(
    'spark',
    canvas(32, 32, (ctx) => {
      const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    }),
  );
  put(
    'ring',
    canvas(96, 96, (ctx) => {
      ctx.strokeStyle = 'rgba(255,210,120,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(48, 48, 30, 0, Math.PI * 2);
      ctx.stroke();
    }),
  );
  put(
    'fish',
    canvas(70, 36, (ctx) => {
      ctx.fillStyle = '#f2a35a';
      ctx.beginPath();
      ctx.ellipse(30, 18, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(48, 18);
      ctx.lineTo(66, 8);
      ctx.lineTo(66, 28);
      ctx.fill();
      ctx.fillStyle = '#2c241c';
      ctx.beginPath();
      ctx.arc(18, 16, 2, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
  put(
    'crate',
    canvas(120, 100, (ctx) => {
      wood(ctx, 8, 20, 104, 70, '#c4844a', 8);
      ctx.fillStyle = '#e25b45';
      ctx.beginPath();
      ctx.arc(40, 48, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0c84a';
      ctx.beginPath();
      ctx.arc(70, 44, 10, 0, Math.PI * 2);
      ctx.fill();
    }),
    true,
  );
  put(
    'beaver',
    canvas(220, 200, (ctx) => {
      ctx.fillStyle = '#8a5a32';
      ctx.beginPath();
      ctx.ellipse(40, 150, 36, 18, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a86b3c';
      ctx.beginPath();
      ctx.ellipse(120, 120, 70, 48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3d7a8';
      ctx.beginPath();
      ctx.ellipse(150, 128, 28, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      eye(ctx, 168, 118, 8, false);
      ctx.fillStyle = '#fff';
      ctx.fillRect(156, 138, 8, 10);
      ctx.fillRect(168, 138, 8, 10);
    }),
  );
  put(
    'heron',
    canvas(160, 240, (ctx) => {
      ctx.strokeStyle = '#3d6f8a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(70, 200);
      ctx.lineTo(70, 120);
      ctx.stroke();
      ctx.fillStyle = '#7eb0c8';
      ctx.beginPath();
      ctx.ellipse(78, 100, 28, 36, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4e2b0';
      ctx.beginPath();
      ctx.ellipse(100, 78, 16, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e0a050';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(112, 80);
      ctx.lineTo(148, 86);
      ctx.stroke();
      eye(ctx, 104, 74, 5, false);
    }),
  );
  put(
    'squirrel',
    canvas(180, 180, (ctx) => {
      ctx.fillStyle = '#d07a45';
      ctx.beginPath();
      ctx.ellipse(70, 110, 36, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(118, 70, 40, 50, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3d2b0';
      ctx.beginPath();
      ctx.arc(78, 78, 22, 0, Math.PI * 2);
      ctx.fill();
      eye(ctx, 86, 74, 6, false);
      ctx.fillStyle = '#f3d2b0';
      ctx.beginPath();
      ctx.ellipse(70, 92, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }),
  );
  put(
    'fan',
    canvas(140, 140, (ctx) => {
      ctx.fillStyle = '#6e8f9a';
      ctx.beginPath();
      ctx.arc(70, 70, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f7f1e4';
      ctx.lineWidth = 6;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(70, 70);
        ctx.lineTo(70 + Math.cos((i * Math.PI) / 2) * 36, 70 + Math.sin((i * Math.PI) / 2) * 36);
        ctx.stroke();
      }
      ctx.fillStyle = '#e7c48a';
      ctx.fillRect(64, 110, 12, 24);
    }),
    true,
  );
  put(
    'boat',
    canvas(280, 140, (ctx) => {
      ctx.fillStyle = '#6e4324';
      ctx.beginPath();
      ctx.moveTo(20, 70);
      ctx.quadraticCurveTo(140, 150, 260, 70);
      ctx.lineTo(230, 62);
      ctx.quadraticCurveTo(140, 118, 50, 62);
      ctx.fill();
      ctx.fillStyle = '#c4844a';
      ctx.fillRect(70, 48, 140, 22);
      ctx.fillStyle = '#f4efe4';
      ctx.fillRect(118, 22, 16, 40);
      ctx.fillStyle = '#e25d4a';
      ctx.beginPath();
      ctx.moveTo(134, 18);
      ctx.lineTo(170, 48);
      ctx.lineTo(134, 48);
      ctx.fill();
    }),
  );
  put(
    'window-frame',
    canvas(260, 200, (ctx) => {
      ctx.fillStyle = '#6e4324';
      roundRect(ctx, 8, 8, 244, 184, 12);
      ctx.fill();
      const g = ctx.createLinearGradient(20, 20, 20, 170);
      g.addColorStop(0, '#fff6d8');
      g.addColorStop(1, '#f0c27a');
      ctx.fillStyle = g;
      roundRect(ctx, 24, 22, 212, 156, 8);
      ctx.fill();
      ctx.strokeStyle = '#8a5a32';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(130, 22);
      ctx.lineTo(130, 178);
      ctx.moveTo(24, 100);
      ctx.lineTo(236, 100);
      ctx.stroke();
    }),
  );
  put('board-valley', paintValleyBoard());
  put('water-valley', paintValleyWater());
  put('board-forest', paintForestBoard());
  put(
    'log-big',
    canvas(260, 90, (ctx) => {
      const g = ctx.createLinearGradient(0, 10, 0, 80);
      g.addColorStop(0, '#c9955c');
      g.addColorStop(0.5, '#8a5a32');
      g.addColorStop(1, '#5c3a22');
      ctx.fillStyle = g;
      roundRect(ctx, 10, 18, 240, 52, 26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,30,10,0.3)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(36, 44, 16, 0, Math.PI * 2);
      ctx.stroke();
    }),
  );
}

function paintValleyBoard(): HTMLCanvasElement {
  return canvas(SW, SH, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 520);
    sky.addColorStop(0, '#8ecff2');
    sky.addColorStop(0.45, '#d7f3ea');
    sky.addColorStop(1, '#f8e7c4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, SW, SH);
    const sun = ctx.createRadialGradient(1180, 110, 10, 1180, 130, 260);
    sun.addColorStop(0, 'rgba(255,248,214,0.95)');
    sun.addColorStop(0.25, 'rgba(255,214,140,0.45)');
    sun.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, SW, 420);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,220,160,0.13)';
    ctx.beginPath();
    ctx.moveTo(1180, 120);
    ctx.lineTo(620, SH);
    ctx.lineTo(1500, SH);
    ctx.fill();
    ctx.restore();
    hill(ctx, SW, 470, '#b7cddd', [
      [0, 390],
      [180, 300],
      [420, 360],
      [680, 250],
      [980, 330],
      [1280, 240],
      [1600, 340],
    ]);
    hill(ctx, SW, 520, '#8fb48a', [
      [0, 430],
      [220, 360],
      [480, 420],
      [760, 340],
      [1100, 400],
      [1400, 350],
      [1600, 430],
    ]);
    const trees: Array<[number, number, number]> = [
      [80, 430, 150],
      [180, 450, 120],
      [260, 430, 170],
      [1380, 440, 160],
      [1500, 450, 130],
      [1560, 430, 150],
    ];
    for (const t of trees) tree(ctx, t[0], t[1], t[2], '#5f9a55', '#6b4a30');
    ctx.fillStyle = '#6eaa45';
    ctx.beginPath();
    ctx.moveTo(0, 500);
    ctx.lineTo(460, 500);
    ctx.quadraticCurveTo(430, 560, 360, SH);
    ctx.lineTo(0, SH);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1140, 505);
    ctx.lineTo(SW, 490);
    ctx.lineTo(SW, SH);
    ctx.lineTo(1240, SH);
    ctx.quadraticCurveTo(1160, 620, 1140, 505);
    ctx.fill();
    ctx.fillStyle = '#87c15a';
    ctx.beginPath();
    ctx.moveTo(0, 500);
    ctx.lineTo(450, 500);
    ctx.quadraticCurveTo(420, 530, 400, 560);
    ctx.lineTo(0, 560);
    ctx.fill();
    specks(ctx, 0, 520, 420, 300, 3, '#edf8c8', 40);
    specks(ctx, 1180, 520, 400, 280, 9, '#d8efb0', 30);
    const rand = mulberry32(4);
    for (let i = 0; i < 8; i++) flower(ctx, 40 + rand() * 280, 560 + rand() * 180, 7 + rand() * 4, rand() > 0.5 ? '#f2d0e4' : '#ffe08a', '#fff');
    for (let i = 0; i < 5; i++) flower(ctx, 1240 + rand() * 280, 560 + rand() * 160, 7, '#f7c1d4', '#fff');
    ctx.fillStyle = '#e7d3a4';
    ctx.beginPath();
    ctx.moveTo(360, SH);
    ctx.quadraticCurveTo(420, 640, 470, valley.waterTop + 30);
    ctx.lineTo(430, valley.waterTop + 80);
    ctx.quadraticCurveTo(380, 760, 320, SH);
    ctx.fill();
    for (const x of valley.posts) {
      wood(ctx, x - 8, 470, 16, 180, '#6e4324', 4);
    }
    ctx.strokeStyle = '#d8c4a0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(valley.posts[0], 478);
    for (let i = 1; i < valley.posts.length; i++) {
      const x = valley.posts[i];
      const prev = valley.posts[i - 1];
      ctx.quadraticCurveTo((prev + x) / 2, 500, x, 478);
    }
    ctx.stroke();
    for (const seg of valley.segs) {
      if (seg.kind !== 'solid') continue;
      wood(ctx, seg.x + 6, valley.plankY, seg.w - 12, valley.plankH, '#c4844a', 6);
    }
    ctx.strokeStyle = 'rgba(90,50,20,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(valley.segs[2].x + 8, valley.plankY + 8);
    ctx.lineTo(valley.segs[2].x + 28, valley.plankY + valley.plankH);
    ctx.moveTo(valley.segs[2].x + valley.segs[2].w - 8, valley.plankY + 6);
    ctx.lineTo(valley.segs[2].x + valley.segs[2].w - 30, valley.plankY + valley.plankH);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const x = 470 + i * 28;
      ctx.strokeStyle = '#2f7a4e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, valley.waterTop + 20);
      ctx.quadraticCurveTo(x + 8, valley.waterTop - 20, x - 2, valley.waterTop - 46);
      ctx.stroke();
      ctx.fillStyle = '#b7d98a';
      ctx.beginPath();
      ctx.ellipse(x - 2, valley.waterTop - 50, 5, 10, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function paintValleyWater(): HTMLCanvasElement {
  return canvas(SW, SH, (ctx) => {
    riverPath(ctx);
    ctx.save();
    ctx.clip();
    const g = ctx.createLinearGradient(0, valley.waterTop, 0, SH);
    g.addColorStop(0, 'rgba(168, 214, 196, 0.55)');
    g.addColorStop(0.25, 'rgba(62, 168, 186, 0.72)');
    g.addColorStop(1, 'rgba(28, 106, 140, 0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SW, SH);
    const rand = mulberry32(11);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(90,70,50,${0.25 + rand() * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(460 + rand() * 700, valley.waterTop + 80 + rand() * 220, 10 + rand() * 18, 6 + rand() * 8, rand(), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(760, valley.waterTop + 36, 180, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function paintForestBoard(): HTMLCanvasElement {
  return canvas(SW, SH, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, SH);
    sky.addColorStop(0, '#f0b27a');
    sky.addColorStop(0.42, '#f6d7a8');
    sky.addColorStop(1, '#6e8f72');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, SW, SH);
    const moon = ctx.createRadialGradient(280, 120, 10, 280, 120, 220);
    moon.addColorStop(0, 'rgba(255,248,220,0.95)');
    moon.addColorStop(0.2, 'rgba(255,236,190,0.45)');
    moon.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, 700, 400);
    ctx.fillStyle = '#f7f1d4';
    ctx.beginPath();
    ctx.arc(280, 120, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,244,220,0.55)';
    const rand = mulberry32(21);
    for (let i = 0; i < 12; i++) {
      ctx.globalAlpha = 0.25 + rand() * 0.4;
      ctx.beginPath();
      ctx.arc(rand() * SW, 40 + rand() * 180, rand() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(190,220,200,0.08)';
    ctx.beginPath();
    ctx.moveTo(280, 120);
    ctx.lineTo(900, SH);
    ctx.lineTo(200, SH);
    ctx.fill();
    ctx.restore();
    hill(ctx, SW, 520, '#16352f', [
      [0, 360],
      [200, 280],
      [480, 340],
      [800, 250],
      [1200, 320],
      [1600, 260],
    ]);
    const row: Array<[number, number, number, string]> = [
      [40, 470, 220, '#14302b'],
      [120, 500, 180, '#1b4038'],
      [230, 480, 240, '#102824'],
      [1320, 490, 230, '#14302b'],
      [1460, 470, 260, '#0e2420'],
      [1560, 500, 180, '#1b4038'],
    ];
    for (const t of row) tree(ctx, t[0], t[1], t[2], t[3], '#1a120e');
    ctx.fillStyle = '#24362c';
    ctx.fillRect(0, 500, SW, 400);
    ctx.fillStyle = '#3c4634';
    ctx.beginPath();
    ctx.moveTo(80, 620);
    ctx.quadraticCurveTo(400, 500, 800, 560);
    ctx.quadraticCurveTo(1200, 620, 1540, 500);
    ctx.lineTo(1540, 640);
    ctx.quadraticCurveTo(1100, 700, 700, 640);
    ctx.quadraticCurveTo(360, 590, 80, 700);
    ctx.fill();
    ctx.fillStyle = '#6f8f62';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(1280, 540);
    ctx.quadraticCurveTo(1460, 470, 1580, 520);
    ctx.lineTo(1580, 620);
    ctx.quadraticCurveTo(1420, 560, 1280, 600);
    ctx.fill();
    ctx.globalAlpha = 1;
    specks(ctx, 100, 560, 1400, 200, 19, '#d7c48a', 26);
    for (const s of forest.stones) {
      ctx.fillStyle = '#4a4034';
      ctx.beginPath();
      ctx.ellipse(s.x, forest.pathY + 8, 54, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6d6256';
      ctx.beginPath();
      ctx.ellipse(s.x, forest.pathY - 6, 36, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    flower(ctx, 180, 500, 16, '#efe4ff', '#ffe08a');
    flower(ctx, 220, 520, 12, '#f6e6ff', '#ffe08a');
    ctx.fillStyle = '#f3e6cf';
    ctx.fillRect(980, 500, 10, 28);
    ctx.fillStyle = '#c4556a';
    ctx.beginPath();
    ctx.ellipse(985, 496, 16, 10, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,200,190,0.12)';
    ctx.beginPath();
    ctx.ellipse(800, 760, 500, 80, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

export type BackdropKind = 'title' | 'camp' | 'valley' | 'forest';

export function paintBackdrop(kind: BackdropKind, w: number, h: number): HTMLCanvasElement {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.floor(w * dpr));
  c.height = Math.max(2, Math.floor(h * dpr));
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (kind === 'valley') drawDaySky(ctx, w, h, false);
  else drawDaySky(ctx, w, h, true);
  if (kind === 'title') drawIsland(ctx, w * 0.5, h * 0.62, Math.min(w, h) * 0.34);
  if (kind === 'camp') drawCampGround(ctx, w, h);
  return c;
}

function drawDaySky(ctx: CanvasRenderingContext2D, w: number, h: number, sunset: boolean): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (sunset) {
    g.addColorStop(0, '#f6a36b');
    g.addColorStop(0.35, '#ffd0a4');
    g.addColorStop(0.7, '#ffe7c4');
    g.addColorStop(1, '#8fbfc4');
  } else {
    g.addColorStop(0, '#8ecff2');
    g.addColorStop(0.55, '#e5f6ea');
    g.addColorStop(1, '#c5e0b0');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const sunX = sunset ? w * 0.72 : w * 0.78;
  const sunY = h * (sunset ? 0.28 : 0.16);
  const sun = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.min(w, h) * 0.35);
  sun.addColorStop(0, 'rgba(255,248,220,0.95)');
  sun.addColorStop(0.2, sunset ? 'rgba(255,170,90,0.45)' : 'rgba(255,220,150,0.4)');
  sun.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  hill(ctx, w, h * 0.78, sunset ? '#e7a07a' : '#a9c4d4', [
    [0, h * 0.62],
    [w * 0.2, h * 0.5],
    [w * 0.45, h * 0.6],
    [w * 0.7, h * 0.46],
    [w, h * 0.58],
  ]);
  hill(ctx, w, h, sunset ? '#6aa24e' : '#7eaf6a', [
    [0, h * 0.7],
    [w * 0.25, h * 0.6],
    [w * 0.55, h * 0.72],
    [w * 0.8, h * 0.58],
    [w, h * 0.68],
  ]);
}

function drawCampGround(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const y = h * 0.58;
  const g = ctx.createLinearGradient(0, y, 0, h);
  g.addColorStop(0, '#7eb85a');
  g.addColorStop(1, '#4f8a3e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, y + 20);
  ctx.quadraticCurveTo(w * 0.5, y - 10, w, y + 30);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  ctx.fillStyle = '#e7c48a';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.92);
  ctx.quadraticCurveTo(w * 0.4, h * 0.84, w, h * 0.9);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  specks(ctx, 0, y, w, h * 0.3, 6, '#f4f0c8', 50);
}

function drawIsland(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number): void {
  ctx.save();
  ctx.translate(cx, cy + s * 0.35);
  ctx.scale(1, 0.28);
  ctx.fillStyle = 'rgba(30,70,80,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 1.15, s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 0.72);
  ctx.fillStyle = '#d8b072';
  const flipper = (x: number, y: number, rot: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.28, s * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  flipper(-s * 0.55, -s * 0.05, -0.4);
  flipper(s * 0.55, -s * 0.02, 0.5);
  flipper(-s * 0.42, s * 0.42, -0.9);
  flipper(s * 0.48, s * 0.4, 0.8);
  ctx.fillStyle = '#e6c48a';
  ctx.beginPath();
  ctx.ellipse(s * 0.78, -s * 0.15, s * 0.28, s * 0.22, 0.4, 0, Math.PI * 2);
  ctx.fill();
  const shell = ctx.createRadialGradient(-s * 0.2, -s * 0.3, s * 0.1, 0, 0, s);
  shell.addColorStop(0, '#8fd0b0');
  shell.addColorStop(0.5, '#3f8f78');
  shell.addColorStop(1, '#1d5c4c');
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.ellipse(0, 0.05 * s, s * 0.72, s * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,50,40,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 0.02 * s, s * 0.28, s * 0.22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#6aaa45';
  ctx.beginPath();
  ctx.arc(-s * 0.2, -s * 0.05, s * 0.08, 0, Math.PI * 2);
  ctx.arc(s * 0.15, s * 0.12, s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c14b';
  ctx.beginPath();
  ctx.arc(-s * 0.05, s * 0.02, s * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx - s * 0.2, cy - s * 0.12, s * 0.18, s * 0.06, -0.4, 0, Math.PI * 2);
  ctx.fill();
}
