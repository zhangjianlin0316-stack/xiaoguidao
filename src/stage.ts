import Phaser from 'phaser';
import { ui } from './ui';

export class StageView {
  readonly root: Phaser.GameObjects.Container;
  canPan = false;
  private pan = 0;
  private scale = 1;
  private top = 72;
  private bottom = 130;
  private dragging = false;
  private moved = false;
  private startX = 0;
  private startY = 0;
  private startPan = 0;
  private minPan = 0;
  private maxPan = 0;
  onTap: ((x: number, y: number) => void) | null = null;

  constructor(
    private scene: Phaser.Scene,
    private sw: number,
    private sh: number,
  ) {
    this.root = scene.add.container(0, 0);
    scene.input.on('pointerdown', this.down, this);
    scene.input.on('pointermove', this.move, this);
    scene.input.on('pointerup', this.up, this);
  }

  layout(top: number, bottom: number): void {
    this.top = top;
    this.bottom = bottom;
    const vw = this.scene.scale.width;
    const vh = this.scene.scale.height;
    const availH = Math.max(140, vh - top - bottom);
    const portrait = vh > vw * 1.05;
    let scale = Math.min(vw / this.sw, availH / this.sh);
    if (portrait) {
      const target = Math.min(this.sw, 980);
      scale = Math.min(vw / target, availH / (this.sh * 0.9));
    }
    this.scale = scale;
    const shownW = this.sw * scale;
    const overflow = Math.max(0, shownW - vw);
    this.canPan = overflow > 8;
    this.minPan = -overflow / 2;
    this.maxPan = overflow / 2;
    this.pan = Phaser.Math.Clamp(this.pan, this.minPan, this.maxPan);
    this.root.setScale(scale);
    this.apply();
    ui.setPanVisible(this.canPan);
  }

  centerOn(stageX: number): void {
    const vw = this.scene.scale.width;
    const shownW = this.sw * this.scale;
    const pan = vw / 2 - stageX * this.scale - (vw - shownW) / 2;
    this.pan = Phaser.Math.Clamp(pan, this.minPan, this.maxPan);
    this.apply();
  }

  nudge(dx: number): void {
    this.pan = Phaser.Math.Clamp(this.pan + dx, this.minPan, this.maxPan);
    this.apply();
  }

  toLocal(px: number, py: number): Phaser.Math.Vector2 {
    const out = new Phaser.Math.Vector2();
    this.root.getWorldTransformMatrix().applyInverse(px, py, out);
    return out;
  }

  destroy(): void {
    const input = this.scene?.input;
    input?.off('pointerdown', this.down, this);
    input?.off('pointermove', this.move, this);
    input?.off('pointerup', this.up, this);
    if (this.root.scene) this.root.destroy();
  }

  private apply(): void {
    const vw = this.scene.scale.width;
    const vh = this.scene.scale.height;
    const availH = Math.max(140, vh - this.top - this.bottom);
    const shownW = this.sw * this.scale;
    const shownH = this.sh * this.scale;
    const x = (vw - shownW) / 2 + this.pan;
    const y = this.top + Math.max(0, (availH - shownH) / 2);
    this.root.setPosition(x, y);
  }

  private down(p: Phaser.Input.Pointer): void {
    this.dragging = true;
    this.moved = false;
    this.startX = p.x;
    this.startY = p.y;
    this.startPan = this.pan;
  }

  private move(p: Phaser.Input.Pointer): void {
    if (!this.dragging || !this.canPan) return;
    const dx = p.x - this.startX;
    const dy = p.y - this.startY;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 14) this.moved = true;
    if (this.moved) {
      this.pan = Phaser.Math.Clamp(this.startPan + dx, this.minPan, this.maxPan);
      this.apply();
    }
  }

  private up(p: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.moved || ui.isBlocked()) return;
    const pt = this.toLocal(p.x, p.y);
    this.onTap?.(pt.x, pt.y);
  }
}

export function nearest<T extends { x: number; y: number; r: number }>(x: number, y: number, spots: T[]): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const s of spots) {
    const d = (x - s.x) ** 2 + (y - s.y) ** 2;
    if (d <= s.r * s.r && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}
