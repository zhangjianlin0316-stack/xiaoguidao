import { leaksUnknownFact } from './puzzles';
import type { Host, Scaffold } from './save';

/**
 * 小苇的脑子。
 * 默认是规则伙伴。若配置了 VITE_LLM_ENDPOINT，会用 LlmBrain 包一层：
 * 观察和结果仍立刻用规则说（稳定、适合孩子），空闲时的提问可以换成模型的话。
 * 接口是同步的 next()，模型请求在后台完成，失败就继续用规则。
 */

export interface GameEvent {
  t: number;
  type: string;
  detail?: string;
}

export type TalkReason = 'inspect' | 'action' | 'result' | 'idle' | 'swap' | 'arrive';

export interface HintOffer {
  id: string;
  text: string;
}

export interface CompanionContext {
  scene: 'camp' | 'valley' | 'forest' | 'title';
  host: Host;
  scaffold: Scaffold;
  reason: TalkReason;
  childHasIdea: boolean;
  afterFailure: boolean;
  idleMs: number;
  situation: string;
  lastEvent?: GameEvent;
  recentEvents: GameEvent[];
  saidIds: string[];
  offerHint?: HintOffer;
  quiet: boolean;
  /** 孩子已经亲眼见过或角色公开说过的事实。模型若说出名单外的结论，改用本地回复。 */
  knownFacts: string[];
  online: boolean;
}

export interface CompanionLine {
  id: string;
  text: string;
  echo: boolean;
  mood: 'quiet' | 'notice' | 'wonder' | 'glad';
}

export interface CompanionBrain {
  next(ctx: CompanionContext): CompanionLine | null;
}

const ACTION = new Set(['place', 'unload', 'load', 'push-log', 'screen', 'select']);

export function childHasIdea(events: GameEvent[], selecting: boolean, now = Date.now()): boolean {
  if (selecting) return true;
  return events.some((e) => ACTION.has(e.type) && now - e.t < 9000);
}

const ECHO: Record<string, string> = {
  unload: '你从车上拿下来一箱。',
  load: '你又装上一箱。',
  'to-dock': '你把一箱放到渡船上。',
  'from-dock': '你把一箱从渡船拿回岸边。',
  window: '你动了窗子。',
  sign: '你动了那块木牌。',
  fan: '你摇了风扇。',
  branch: '你在看树枝。',
  boardsign: '你在看木牌。',
};

export class RuleBrain implements CompanionBrain {
  next(ctx: CompanionContext): CompanionLine | null {
    if (ctx.quiet && ctx.reason !== 'result') return null;
    if (ctx.reason === 'result' || ctx.reason === 'inspect' || ctx.reason === 'arrive' || ctx.reason === 'swap') {
      if (!ctx.situation.trim()) return null;
      const id = `${ctx.reason}:${ctx.lastEvent?.detail ?? ctx.situation.slice(0, 12)}`;
      return {
        id,
        text: ctx.situation,
        echo: false,
        mood: ctx.reason === 'result' ? 'notice' : 'quiet',
      };
    }
    if (ctx.reason === 'action') {
      const detail = ctx.lastEvent?.detail ?? '';
      if (ctx.host === 'parent' && this.parentRushing(ctx) && !ctx.saidIds.includes('parent-slow')) {
        return {
          id: 'parent-slow',
          text: '你放得很快。要不要停一下，听小朋友讲讲想试什么？',
          echo: false,
          mood: 'wonder',
        };
      }
      const text = ECHO[detail];
      if (!text) return null;
      return { id: `echo:${detail}:${ctx.lastEvent?.t ?? 0}`, text, echo: true, mood: 'quiet' };
    }
    if (ctx.reason === 'idle') {
      if (ctx.quiet || ctx.childHasIdea) return null;
      if (!ctx.offerHint) return null;
      if (ctx.scaffold === 'low') return null;
      if (ctx.saidIds.includes(ctx.offerHint.id)) return null;
      if (ctx.scaffold === 'mid' && !ctx.afterFailure) return null;
      if (ctx.offerHint.text.includes('你可以问谁')) return null;
      if (ctx.idleMs < 45000) return null;
      return { id: ctx.offerHint.id, text: ctx.offerHint.text, echo: false, mood: 'wonder' };
    }
    return null;
  }

  private parentRushing(ctx: CompanionContext): boolean {
    const now = Date.now();
    const places = ctx.recentEvents.filter((e) => e.type === 'place' && now - e.t < 8000);
    return places.length >= 2;
  }
}

const SYSTEM = `你是「小苇」，小龟岛上的芦苇小精灵，陪小朋友做探究。
只用简体中文，一到两句短句。
描述刚刚发生的事，或问一个开放问题。
不要直接说出完整做法，不要列举步骤。
如果 childHasIdea 为 true，只轻轻重复孩子正在做的事，不要给下一步。
语气温暖、具体，不吓唬人。不要用「失败」。`;

export class LlmBrain implements CompanionBrain {
  private cache = new Map<string, CompanionLine>();
  private inflight: AbortController | null = null;
  private epoch = 0;

  constructor(
    private endpoint: string,
    private apiKey: string | undefined,
    private fallback: CompanionBrain,
  ) {}

  abort(): void {
    this.epoch += 1;
    this.inflight?.abort();
    this.inflight = null;
    this.cache.clear();
  }

  next(ctx: CompanionContext): CompanionLine | null {
    const ruled = this.fallback.next(ctx);
    if (!ctx.online || ctx.quiet) return ruled;
    if (ctx.reason !== 'idle' && ctx.reason !== 'action') return ruled;
    const key = signature(ctx);
    const hit = this.cache.get(key);
    if (hit) return leaksUnknownFact(hit.text, ctx.knownFacts) ? ruled : hit;
    this.fetchLater(key, ctx, this.epoch);
    return ruled;
  }

  private fetchLater(key: string, ctx: CompanionContext, epoch: number): void {
    this.inflight?.abort();
    const ac = new AbortController();
    this.inflight = ac;
    const timer = window.setTimeout(() => ac.abort(), 8000);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    fetch(this.endpoint, {
      method: 'POST',
      headers,
      signal: ac.signal,
      body: JSON.stringify({
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: JSON.stringify(slim(ctx)) },
        ],
      }),
    })
      .then((r) => r.json())
      .then((data: { choices?: { message?: { content?: string } }[]; text?: string }) => {
        if (epoch !== this.epoch) return;
        const text = data?.choices?.[0]?.message?.content ?? data?.text ?? '';
        if (typeof text !== 'string' || !text.trim()) return;
        const clean = text.trim().replace(/\s+/g, ' ').slice(0, 80);
        if (leaksUnknownFact(clean, ctx.knownFacts)) return;
        this.cache.set(key, { id: `llm:${key}`, text: clean, echo: ctx.childHasIdea, mood: 'wonder' });
      })
      .catch(() => {
        /* 切回本地回复 */
      })
      .finally(() => {
        window.clearTimeout(timer);
        if (this.inflight === ac) this.inflight = null;
      });
  }
}

function signature(ctx: CompanionContext): string {
  return [ctx.scene, ctx.reason, ctx.host, ctx.situation, ctx.offerHint?.id ?? '', ctx.childHasIdea ? '1' : '0'].join('|');
}

function slim(ctx: CompanionContext) {
  return {
    scene: ctx.scene,
    host: ctx.host,
    scaffold: ctx.scaffold,
    reason: ctx.reason,
    childHasIdea: ctx.childHasIdea,
    situation: ctx.situation,
    hintAllowed: ctx.offerHint?.text ?? null,
    recent: ctx.recentEvents.slice(-6).map((e) => e.detail ?? e.type),
  };
}

let brain: CompanionBrain | null = null;

export function companion(): CompanionBrain {
  if (brain) return brain;
  const rules = new RuleBrain();
  const endpoint = import.meta.env.VITE_LLM_ENDPOINT?.trim();
  brain = endpoint ? new LlmBrain(endpoint, import.meta.env.VITE_LLM_KEY, rules) : rules;
  return brain;
}

export function abortCompanion(): void {
  if (brain && 'abort' in brain && typeof brain.abort === 'function') brain.abort();
}
