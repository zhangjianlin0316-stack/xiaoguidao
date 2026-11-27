import '@fontsource/zcool-kuaile/latin-400.css';
import '@fontsource/zcool-kuaile/chinese-simplified-400.css';
import './style.css';
import Phaser from 'phaser';
import { audio } from './audio';
import { BootScene } from './scenes/BootScene';
import { CampScene } from './scenes/CampScene';
import { ForestScene } from './scenes/ForestScene';
import { TitleScene } from './scenes/TitleScene';
import { ValleyScene } from './scenes/ValleyScene';
import { travel } from './sceneKit';
import { game } from './state';
import { ui } from './ui';

ui.mount();
audio.setMix(game.save.settings.music, game.save.settings.sfx, game.save.settings.muted);

const gameApp = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1b2430',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  render: { antialias: true, antialiasGL: true, pixelArt: false, roundPixels: false, powerPreference: 'high-performance' },
  scene: [BootScene, TitleScene, CampScene, ValleyScene, ForestScene],
  banner: false,
});

window.addEventListener('pointerdown', () => audio.unlock(), { passive: true });

window.addEventListener('xiaogui-go', (ev) => {
  const key = (ev as CustomEvent<string>).detail;
  const current = gameApp.scene.getScenes(true)[0];
  if (!current || !key) return;
  const title = key === 'title' ? '小岛' : key === 'valley' ? '河谷' : key === 'forest' ? '森林' : '营地';
  travel(current, key, title, '记住了');
});

gameApp.events.once(Phaser.Core.Events.READY, () => {
  gameApp.canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    ui.toast('画面顿了一下，正在恢复。');
  });
  gameApp.canvas.addEventListener('webglcontextrestored', () => {
    ui.toast('画面回来了。');
  });
});
