import Phaser from 'phaser';
import { ensureTextures } from '../art';
import { ui } from '../ui';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create(): void {
    ui.setLoading('正在铺开小岛…');
    const start = () => {
      ensureTextures(this);
      ui.setLoading(null);
      this.scene.start('title');
    };
    const fonts = document.fonts;
    if (fonts?.load) {
      void fonts.load('24px "ZCOOL KuaiLe"').then(start).catch(start);
    } else {
      start();
    }
  }
}
