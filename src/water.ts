import Phaser from 'phaser';

const FRAG = [
  '#define SHADER_NAME WATER_RIPPLE_FS',
  'precision mediump float;',
  'uniform sampler2D uMainSampler;',
  'uniform float uTime;',
  'varying vec2 outTexCoord;',
  'void main ()',
  '{',
  '    vec2 uv = outTexCoord;',
  '    float wave = sin(uv.x * 26.0 + uTime * 1.7) * 0.012;',
  '    wave += sin(uv.y * 18.0 - uTime * 1.3) * 0.008;',
  '    uv.y += sin(uv.x * 14.0 + uTime * 1.1) * 0.018;',
  '    uv.x += wave;',
  '    vec4 col = texture2D(uMainSampler, uv);',
  '    float caustic = sin((uv.x + uTime * 0.12) * 46.0) * sin((uv.y - uTime * 0.18) * 34.0);',
  '    col.rgb += vec3(0.10, 0.18, 0.16) * (caustic * 0.5 + 0.5) * col.a;',
  '    float sheen = smoothstep(0.42, 0.58, sin(uv.x * 30.0 + uv.y * 8.0 - uTime * 2.0));',
  '    col.rgb += vec3(1.0, 0.96, 0.86) * sheen * 0.12 * col.a;',
  '    gl_FragColor = col;',
  '}',
].join('\n');

export class WaterPipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game: Phaser.Game) {
    super({ game, name: 'water-ripple', fragShader: FRAG });
  }

  onPreRender(): void {
    this.set1f('uTime', this.game.loop.time / 1000);
  }
}

export function rippleWater(image: Phaser.GameObjects.Image): void {
  const renderer = image.scene.game.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  renderer.pipelines.addPostPipeline('water-ripple', WaterPipeline);
  image.setPostPipeline(WaterPipeline);
}
