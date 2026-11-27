import { icons } from './art';
import { audio } from './audio';
import { abortCompanion } from './companion';
import { FACTS } from './copy';
import { exportProgress } from './save';
import { game, persist, resetProgress, takeoverTab } from './state';
import type { Host, Scaffold } from './save';

export interface TrayItem {
  id: string;
  label: string;
  icon?: string;
  selected?: boolean;
  dim?: boolean;
}

type Handlers = {
  onTray: (id: string) => void;
  onTest: () => void;
  onBack: () => void;
  onHost: () => void;
  onPan: (dir: -1 | 1) => void;
  onReplay: () => void;
  onDemo: () => void;
};

const handlers: Handlers = {
  onTray: () => undefined,
  onTest: () => undefined,
  onBack: () => undefined,
  onHost: () => undefined,
  onPan: () => undefined,
  onReplay: () => undefined,
  onDemo: () => undefined,
};

let root: HTMLElement;
let modalOpen = false;
let playing = false;
let titleOpts: {
  canContinue: boolean;
  resume: string;
  note: string | null;
  onContinue: () => void;
  onStart: () => void;
  onNew: () => void;
} | null = null;
let snoozeUntil = 0;
let captionTimer = 0;
let toastTimer = 0;
let holdRaf = 0;
let holdStart = 0;
let holdOpened = false;

export const ui = {
  mount() {
    root = document.getElementById('ui')!;
    root.innerHTML = '';
    const caption = el('div', '', '', 'caption');
    const portrait = document.createElement('img');
    portrait.alt = '小苇';
    const words = el('div');
    words.append(el('span', 'who', '小苇'), el('p', '', ''));
    caption.append(portrait, words);
    root.append(
      el('div', 'loading', '正在铺开小岛…', 'loading'),
      hud(),
      caption,
      dock(),
      el('div', '', '', 'scrim'),
      el('div', '', '', 'toast'),
      el('div', '', '', 'flash'),
    );
    hide(byId('caption'));
    hide(byId('scrim'));
    hide(byId('toast'));
    hide(byId('flash'));
    hide(byId('hud'));
    hide(byId('dock'));
    wireChrome();
    window.setInterval(restTick, 4000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        window.clearTimeout(captionTimer);
        persist();
      } else if (game.lastLine) {
        ui.toast('点一下继续');
      }
    });
  },
  setLoading(text: string | null) {
    const node = byId('loading');
    if (!text) {
      hide(node);
      return;
    }
    node.textContent = text;
    show(node);
  },
  showTitle(opts: {
    canContinue: boolean;
    resume: string;
    note: string | null;
    onContinue: () => void;
    onStart: () => void;
    onNew: () => void;
  }) {
    titleOpts = opts;
    playing = false;
    this.renderTitle();
  },
  renderTitle() {
    const opts = titleOpts;
    if (!opts) return;
    hide(byId('hud'));
    hide(byId('dock'));
    hide(byId('caption'));
    const scrim = byId('scrim');
    scrim.style.background = 'transparent';
    scrim.replaceChildren();
    const wrap = el('div', 'title-layer');
    wrap.style.pointerEvents = 'none';
    const card = el('div', 'title-card');
    card.append(
      el('p', 'kicker', '一座慢慢来的小岛'),
      el('h1', '', '小龟岛探险队'),
      el('p', 'tag', '看一看，试一试，再改一改'),
    );
    if (opts.note) card.append(el('div', 'banner', opts.note));
    const actions = el('div', 'title-actions');
    if (opts.canContinue) {
      const cont = button(`从这里继续`, true);
      cont.dataset.testid = 'continue';
      const small = document.createElement('small');
      small.textContent = `上次在这里：${opts.resume}`;
      cont.append(small);
      cont.addEventListener('click', opts.onContinue);
      actions.append(cont);
      const again = button('进入营地', false, true);
      again.dataset.testid = 'enter-camp';
      again.addEventListener('click', opts.onStart);
      actions.append(again);
      const neu = button('新的探险', false, true);
      neu.addEventListener('click', () => {
        this.card({
          kicker: '重新开始',
          title: '把这次的发现收起来？',
          body: '营地和两个样本章节会回到最开始。家长设置还留着。',
          buttons: [
            { label: '重新开始', primary: true, onClick: opts.onNew },
            { label: '先不', onClick: () => this.closeCard() },
          ],
        });
      });
      actions.append(neu);
    } else {
      const start = button('进入营地', true);
      start.dataset.testid = 'enter-camp';
      start.addEventListener('click', opts.onStart);
      actions.append(start);
    }
    const parent = button('家长', false, true);
    parent.addEventListener('click', () => this.openParent());
    actions.append(parent);
    card.append(actions);
    wrap.append(card);
    scrim.append(wrap);
    show(scrim);
    modalOpen = false;
  },
  hideTitle() {
    const scrim = byId('scrim');
    scrim.style.background = 'rgba(28, 20, 14, 0.35)';
    if (!modalOpen) hide(scrim);
  },
  playMode(on: boolean) {
    playing = on;
    if (on) {
      titleOpts = null;
      show(byId('hud'));
      show(byId('dock'));
      this.hideTitle();
      byId('btn-sound').textContent = game.save.settings.muted ? '声音关' : '声音开';
      byId('btn-mic').style.display = game.save.settings.onlineCompanion ? '' : 'none';
    } else {
      hide(byId('hud'));
      hide(byId('dock'));
    }
    this.syncHost();
  },
  setHud(place: string, objective: string, progress: string, showBack: boolean) {
    byId('place').textContent = place;
    byId('objective').textContent = objective;
    byId('progress').textContent = progress;
    const back = byId('btn-back') as HTMLButtonElement;
    back.style.display = showBack ? '' : 'none';
  },
  setTray(items: TrayItem[] | null, hint: string, testLabel: string | null) {
    const tray = byId('tray');
    tray.replaceChildren();
    if (!items) {
      hide(byId('dock'));
      return;
    }
    show(byId('dock'));
    byId('hint').textContent = hint;
    for (const item of items) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip' + (item.selected ? ' selected' : '') + (item.dim ? ' dim' : '');
      chip.dataset.testid = `chip-${item.id}`;
      if (item.icon && icons[item.icon]) {
        const img = document.createElement('img');
        img.src = icons[item.icon];
        img.alt = '';
        chip.append(img);
      }
      chip.append(el('b', '', item.label));
      chip.addEventListener('click', () => {
        audio.sfx('click');
        handlers.onTray(item.id);
      });
      tray.append(chip);
    }
    const test = byId('btn-test') as HTMLButtonElement;
    if (!testLabel) {
      test.style.display = 'none';
    } else {
      test.style.display = '';
      test.textContent = testLabel;
    }
  },
  setTestEnabled(on: boolean) {
    (byId('btn-test') as HTMLButtonElement).disabled = !on;
  },
  setPanVisible(on: boolean) {
    byId('pan-btns').style.display = on ? 'flex' : 'none';
  },
  caption(text: string | null, quiet = false, state: 'listen' | 'wonder' | 'record' | 'quiet' = 'listen') {
    window.clearTimeout(captionTimer);
    const node = byId('caption');
    if (!text) {
      hide(node);
      return;
    }
    node.classList.toggle('quiet', quiet);
    const img = node.querySelector('img') as HTMLImageElement;
    if (icons.wei) img.src = icons.wei;
    const who = node.querySelector('.who');
    if (who) who.textContent = `小苇 · ${{ listen: '在听', wonder: '在想', record: '在记', quiet: '安静' }[state]}`;
    const p = node.querySelector('p')!;
    p.textContent = text;
    game.lastLine = text;
    show(node);
    if (document.hidden) return;
    captionTimer = window.setTimeout(() => hide(node), quiet ? 3400 : 8000);
  },
  setWeiState(state: 'listen' | 'wonder' | 'record' | 'quiet') {
    const who = document.querySelector('#caption .who');
    if (who) who.textContent = `小苇 · ${{ listen: '在听', wonder: '在想', record: '在记', quiet: '安静' }[state]}`;
  },
  card(opts: { kicker?: string; title: string; body: string; buttons: { label: string; primary?: boolean; testid?: string; onClick: () => void }[] }) {
    modalOpen = true;
    const scrim = byId('scrim');
    scrim.style.background = 'rgba(28, 20, 14, 0.35)';
    scrim.replaceChildren();
    const card = el('div', 'card');
    if (opts.kicker) card.append(el('p', 'kicker', opts.kicker));
    card.append(el('h2', '', opts.title), el('p', '', opts.body));
    const row = el('div', 'card-actions');
    for (const b of opts.buttons) {
      const btn = button(b.label, !!b.primary);
      if (b.testid) btn.dataset.testid = b.testid;
      btn.addEventListener('click', () => {
        audio.sfx('click');
        b.onClick();
      });
      row.append(btn);
    }
    card.append(row);
    scrim.append(card);
    show(scrim);
  },
  dismiss() {
    modalOpen = false;
    titleOpts = null;
    const scrim = byId('scrim');
    scrim.replaceChildren();
    hide(scrim);
  },
  closeCard() {
    modalOpen = false;
    if (!playing && titleOpts) {
      this.renderTitle();
      return;
    }
    const scrim = byId('scrim');
    scrim.replaceChildren();
    hide(scrim);
  },
  isBlocked() {
    return modalOpen;
  },
  toast(text: string) {
    const node = byId('toast');
    node.textContent = text;
    show(node);
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => hide(node), 2600);
  },
  flash(title: string, sub: string) {
    const node = byId('flash');
    node.replaceChildren();
    const box = el('div');
    box.append(el('strong', '', title), el('span', '', sub));
    node.append(box);
    show(node);
    window.setTimeout(() => hide(node), 700);
  },
  syncHost() {
    const host = game.save.host;
    const btn = byId('btn-host');
    btn.textContent = host === 'parent' ? '爸爸妈妈在操作' : '小朋友在操作';
    btn.classList.toggle('host-parent', host === 'parent');
    document.body.dataset.host = host;
  },
  setHandlers(next: Partial<Handlers>) {
    if (next.onTray) handlers.onTray = next.onTray;
    if (next.onTest) handlers.onTest = next.onTest;
    if (next.onBack) handlers.onBack = next.onBack;
    if (next.onHost) handlers.onHost = next.onHost;
    if (next.onPan) handlers.onPan = next.onPan;
    if (next.onReplay) handlers.onReplay = next.onReplay;
    if (next.onDemo) handlers.onDemo = next.onDemo;
  },
  clearHandlers() {
    handlers.onTray = () => undefined;
    handlers.onTest = () => undefined;
    handlers.onBack = () => undefined;
    handlers.onHost = () => undefined;
    handlers.onPan = () => undefined;
    handlers.onReplay = () => undefined;
    handlers.onDemo = () => undefined;
  },
  openParent() {
    modalOpen = true;
    const scrim = byId('scrim');
    scrim.style.background = 'rgba(28, 20, 14, 0.35)';
    scrim.replaceChildren();
    const card = el('div', 'card');
    card.append(el('p', 'kicker', '只在这台设备上'), el('h2', '', '家长'), el('p', 'fine', '这些开关不上传，也不需要账号。'));
    const settings = game.save.settings;
    card.append(slider('音乐', settings.music, (v) => {
      game.save.settings.music = v;
      audio.setMix(v, game.save.settings.sfx, game.save.settings.muted);
      persist();
    }));
    card.append(slider('音效', settings.sfx, (v) => {
      game.save.settings.sfx = v;
      audio.setMix(game.save.settings.music, v, game.save.settings.muted);
      persist();
    }));
    card.append(choice('小苇的话', [
      ['low', '很少'],
      ['mid', '刚好'],
      ['high', '多一些'],
    ], settings.scaffold, (v) => {
      game.save.settings.scaffold = v as Scaffold;
      persist();
    }));
    card.append(choice('休息提醒', [
      ['0', '关'],
      ['15', '15 分钟'],
      ['30', '30 分钟'],
    ], String(settings.restMin), (v) => {
      game.save.settings.restMin = Number(v) as 0 | 15 | 30;
      persist();
    }));
    const motion = document.createElement('label');
    motion.className = 'field';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = settings.reduceMotion;
    box.addEventListener('change', () => {
      game.save.settings.reduceMotion = box.checked;
      persist();
    });
    motion.append(box, document.createTextNode(' 减少晃动'));
    card.append(motion);
    card.append(toggleLine('允许在线理解（默认关闭，撤回后下一句不再联网）', settings.onlineCompanion, (on) => {
      game.save.settings.onlineCompanion = on;
      if (!on) {
        void import('./companion').then((mod) => mod.abortCompanion());
      }
      persist();
    }));
    card.append(toggleLine('研究：两章同时开放', settings.sampleBoth, (on) => {
      game.save.settings.sampleBoth = on;
      if (on && game.save.forest.status === 'locked') game.save.forest.status = 'available';
      persist();
    }));
    const exp = button('导出进度文件');
    exp.addEventListener('click', () => {
      const blob = new Blob([exportProgress(game.save)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'xiaoguidao-progress.json';
      link.click();
      URL.revokeObjectURL(link.href);
    });
    card.append(exp);
    card.append(el('p', 'fine', '公开运营未开启，这版不收集姓名，也不做实名和时段限制。进度文件不含语音。'));
    const clear = button('清除这台设备上的存档');
    clear.addEventListener('click', () => {
      this.card({
        title: '清除进度？',
        body: '两个样本章节和发现都会忘掉。家长设置会留下。',
        buttons: [
          {
            label: '清除',
            primary: true,
            onClick: () => {
              resetProgress();
              this.closeCard();
              this.toast('进度已清除');
              window.dispatchEvent(new CustomEvent('xiaogui-go', { detail: 'title' }));
            },
          },
          { label: '留下', onClick: () => this.openParent() },
        ],
      });
    });
    const close = button('好', true);
    close.addEventListener('click', () => this.closeCard());
    const row = el('div', 'card-actions');
    row.append(clear, close);
    card.append(row);
    scrim.append(card);
    show(scrim);
  },
  openJournal() {
    const lines: string[] = [];
    for (const id of game.save.valley.puzzle.evidence) lines.push(FACTS[id] ?? id);
    for (const id of game.save.forest.puzzle.evidence) lines.push(FACTS[id] ?? id);
    if (game.save.forest.puzzle.sawSign) lines.push(FACTS['saw-sign']);
    if (game.save.forest.puzzle.sawBranch) lines.push('树枝在动，但是碰不到窗。');
    const trials = [...game.save.valley.trials, ...game.save.forest.trials].slice(0, 8);
    const body = document.createElement('div');
    const a = el('p', '', lines.length ? '看到的' : '还没有记下发现。点一景点一点，就会出现在这里。');
    body.append(a);
    if (lines.length) {
      const ul = document.createElement('ul');
      ul.className = 'journal';
      for (const line of lines) ul.append(el('li', '', line));
      body.append(ul);
    }
    if (trials.length) {
      body.append(el('p', '', '试过的'));
      const ul = document.createElement('ul');
      ul.className = 'journal';
      for (const line of trials) ul.append(el('li', '', line));
      body.append(ul);
    }
    modalOpen = true;
    const scrim = byId('scrim');
    scrim.style.background = 'rgba(28, 20, 14, 0.35)';
    const card = el('div', 'card');
    card.append(el('p', 'kicker', '记录'), el('h2', '', '我们记下的'), body);
    const close = button('好', true);
    close.addEventListener('click', () => this.closeCard());
    card.append(close);
    scrim.replaceChildren(card);
    show(scrim);
  },
};

function toggleLine(label: string, checked: boolean, on: (v: boolean) => void): HTMLElement {
  const field = document.createElement('label');
  field.className = 'field';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = checked;
  box.addEventListener('change', () => on(box.checked));
  field.append(box, document.createTextNode(` ${label}`));
  return field;
}

function restTick(): void {
  if (game.tabBlocked && !modalOpen) {
    ui.card({
      kicker: '另一个页面',
      title: '进度正在那边写',
      body: '两个页面同时玩时，只保留一处写入。要在这个页面接管吗？',
      buttons: [
        { label: '在这里接管', primary: true, onClick: () => { takeoverTab(); ui.closeCard(); } },
        { label: '先不', onClick: () => ui.closeCard() },
      ],
    });
    return;
  }
  const mins = game.save.settings.restMin;
  if (!mins || modalOpen) return;
  if (Date.now() < snoozeUntil) return;
  if (Date.now() - game.sessionStartedAt < mins * 60 * 1000) return;
  snoozeUntil = Date.now() + 10 * 60 * 1000;
  ui.card({
    kicker: '休息一下',
    title: '已经玩了一会儿',
    body: '起来看看远处，喝口水，再回来也很好。小岛会等你们。',
    buttons: [
      { label: '再玩一会儿', primary: true, onClick: () => ui.closeCard() },
      {
        label: '先回到标题',
        onClick: () => {
          ui.closeCard();
          window.dispatchEvent(new CustomEvent('xiaogui-go', { detail: 'title' }));
        },
      },
    ],
  });
}

function wireChrome(): void {
  const mic = byId('btn-mic');
  let micCancelled = false;
  mic.addEventListener('pointerdown', () => {
    micCancelled = false;
  });
  mic.addEventListener('pointerleave', () => {
    if (!micCancelled) {
      micCancelled = true;
      abortCompanion();
      ui.toast('已经取消，没有送出声音。');
    }
  });
  mic.addEventListener('pointerup', () => {
    if (micCancelled) return;
    ui.toast('这台设备没有连上语音。可以用下面的句子问，声音不会上传。');
  });
  byId('btn-journal').addEventListener('click', () => {
    audio.sfx('click');
    ui.openJournal();
  });
  byId('btn-quiet').addEventListener('click', () => {
    game.save.settings.weiQuiet = !game.save.settings.weiQuiet;
    persist();
    byId('btn-quiet').textContent = game.save.settings.weiQuiet ? '小苇在听' : '小苇安静';
    audio.sfx('click');
  });
  byId('btn-replay').addEventListener('click', () => {
    audio.sfx('click');
    handlers.onReplay();
  });
  byId('btn-demo').addEventListener('click', () => {
    audio.sfx('click');
    handlers.onDemo();
  });
  byId('btn-back').addEventListener('click', () => {
    audio.sfx('click');
    handlers.onBack();
  });
  byId('btn-test').addEventListener('click', () => {
    audio.sfx('click');
    handlers.onTest();
  });
  byId('btn-host').addEventListener('click', () => {
    audio.sfx('click');
    const next: Host = game.save.host === 'child' ? 'parent' : 'child';
    ui.card({
      kicker: '同一台设备',
      title: next === 'parent' ? '换成爸爸妈妈来操作？' : '换成小朋友来操作？',
      body: next === 'parent'
        ? '换过来之后，小苇会多提醒大人先问问孩子。一个人也可以轮流扮演两个角色。'
        : '接下来按小朋友的节奏来。小苇会少给下一步，多看你们正在试的事。',
      buttons: [
        {
          label: '换过来',
          primary: true,
          testid: 'host-confirm',
          onClick: () => {
            game.save.host = next;
            game.save.metParent = true;
            persist();
            ui.syncHost();
            ui.closeCard();
            handlers.onHost();
          },
        },
        { label: '先不换', onClick: () => ui.closeCard() },
      ],
    });
  });
  const parent = byId('btn-parent');
  const startHold = () => {
    holdOpened = false;
    holdStart = performance.now();
    const tick = () => {
      const t = (performance.now() - holdStart) / 1100;
      parent.style.setProperty('--hold', String(Math.min(1, t)));
      if (t >= 1) {
        holdOpened = true;
        parent.style.setProperty('--hold', '0');
        audio.sfx('click');
        ui.openParent();
        return;
      }
      holdRaf = requestAnimationFrame(tick);
    };
    holdRaf = requestAnimationFrame(tick);
  };
  const endHold = () => {
    cancelAnimationFrame(holdRaf);
    parent.style.setProperty('--hold', '0');
    const held = performance.now() - holdStart;
    if (!holdOpened && held > 180 && held < 1100) ui.toast('请长按一会儿，免得误碰到。');
  };
  parent.addEventListener('pointerdown', startHold);
  parent.addEventListener('pointerup', endHold);
  parent.addEventListener('pointerleave', endHold);
  byId('btn-sound').addEventListener('click', () => {
    game.save.settings.muted = !game.save.settings.muted;
    audio.setMix(game.save.settings.music, game.save.settings.sfx, game.save.settings.muted);
    audio.unlock();
    persist();
    byId('btn-sound').textContent = game.save.settings.muted ? '声音关' : '声音开';
    audio.sfx('click');
  });
  byId('pan-left').addEventListener('click', () => handlers.onPan(-1));
  byId('pan-right').addEventListener('click', () => handlers.onPan(1));
  byId('caption').addEventListener('click', () => ui.caption(null));
}

function hud(): HTMLElement {
  const bar = el('header', '', '', 'hud');
  const left = el('div');
  left.append(el('div', 'place', '', 'place'), el('div', 'objective', '', 'objective'), el('div', 'progress', '', 'progress'));
  const actions = el('div', 'hud-actions');
  actions.append(
    button('声音开', false, true, 'btn-sound'),
    button('按住说话', false, true, 'btn-mic'),
    button('小苇安静', false, true, 'btn-quiet'),
    button('重听', false, true, 'btn-replay'),
    button('示范', false, true, 'btn-demo'),
    button('记录', false, true, 'btn-journal'),
    button('小朋友在操作', false, true, 'btn-host'),
    button('家长', false, true, 'btn-parent'),
    button('回营地', false, true, 'btn-back'),
  );
  bar.append(left, actions);
  return bar;
}

function dock(): HTMLElement {
  const dock = el('div', '', '', 'dock');
  dock.append(el('div', 'hint', '', 'hint'));
  const row = el('div', 'dock-row');
  const pans = el('div', 'pan-btns', '', 'pan-btns');
  pans.append(button('向左看', false, true, 'pan-left'), button('向右看', false, true, 'pan-right'));
  pans.style.display = 'none';
  row.append(pans, button('试一试', true, false, 'btn-test'));
  dock.append(el('div', 'tray', '', 'tray'), row);
  return dock;
}

function slider(label: string, value: number, on: (v: number) => void): HTMLElement {
  const field = el('label', 'field', label);
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '0';
  input.max = '1';
  input.step = '0.01';
  input.value = String(value);
  input.addEventListener('input', () => on(Number(input.value)));
  field.append(input);
  return field;
}

function choice(label: string, options: Array<[string, string]>, current: string, on: (v: string) => void): HTMLElement {
  const field = el('div', 'field', label);
  const row = el('div', 'choices');
  for (const [id, text] of options) {
    const b = button(text, id === current, true);
    b.setAttribute('aria-pressed', id === current ? 'true' : 'false');
    b.addEventListener('click', () => {
      on(id);
      for (const child of row.children) child.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-pressed', 'true');
    });
    row.append(b);
  }
  field.append(row);
  return field;
}

function button(text: string, primary = false, ghost = false, id?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.className = primary ? 'primary' : ghost ? 'ghost' : '';
  if (id) b.id = id;
  return b;
}

function el(tag: string, className = '', text = '', id = ''): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (id) node.id = id;
  if (text) node.textContent = text;
  return node;
}

function byId(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function hide(node: HTMLElement): void {
  node.style.display = 'none';
}

function show(node: HTMLElement): void {
  node.style.display = '';
}
