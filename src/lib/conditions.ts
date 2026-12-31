// 사용자가 거는 조건과, 그것을 계산용 규칙(Rule)으로 바꾸는 부분
import type { Draw } from './data.ts';
import { comboKey, SUM_MAX, SUM_MIN, type Advice, type Rule, type RuleKey } from './engine.ts';
import { absentNumbers, autoPrevPercent, getStats, hotNumbers, PERIODS, type Period } from './stats.ts';

export interface Conditions {
  /** count: 한 게임에 최대 max개 / ratio: 5게임 번호 30개 중 percent% (0~100, 10 단위) */
  hot: { on: boolean; period: Period; mode: 'count' | 'ratio'; max: number; percent: number };
  exclude: { on: boolean; period: Period; numbers: number[] };
  /** 5게임 번호 30개 중 이전 회차 번호의 최대 비율. 0~50, 10 단위 */
  prev: { on: boolean; percent: number };
  odd: { on: boolean; odd: number };
  sum: { on: boolean; min: number; max: number };
  low: { on: boolean; low: number };
  pairs: { on: boolean; max: number };
  decade: { on: boolean; max: number };
  ending: { on: boolean; max: number };
  past: { on: boolean };
  /** 보기만 하는 기간. 추첨에는 쓰지 않는다. */
  view: { pattern: Period; analysis: Period };
}

export type ConditionKey = Exclude<keyof Conditions, 'view'>;
export const NUMBER_KEYS = ['hot', 'exclude', 'prev'] as const;
export const PATTERN_KEYS = ['odd', 'sum', 'low', 'pairs', 'decade', 'ending', 'past'] as const;
export type PatternKey = (typeof PATTERN_KEYS)[number];

export const CONDITION_NAMES: Record<ConditionKey, string> = {
  hot: '자주 나온 번호',
  exclude: '제외수',
  prev: '이전 회차 번호 섞기',
  odd: '홀짝 비율',
  sum: '번호 합계',
  low: '고저 비율',
  pairs: '연속번호',
  decade: '번호대별 개수',
  ending: '끝수 제한',
  past: '지난 1등 조합 빼기',
};

export const DEFAULT_CONDITIONS: Conditions = {
  hot: { on: true, period: 5, mode: 'count', max: 3, percent: 40 },
  exclude: { on: false, period: 5, numbers: [] },
  prev: { on: false, percent: 20 },
  odd: { on: true, odd: 3 },
  sum: { on: true, min: 120, max: 160 },
  low: { on: false, low: 3 },
  pairs: { on: true, max: 1 },
  decade: { on: true, max: 2 },
  ending: { on: false, max: 2 },
  past: { on: true },
  view: { pattern: 5, analysis: 5 },
};

/** 한 번에 뽑는 게임 수 */
export const GAMES = 5;
export const SLOTS = GAMES * 6;

/** 비율을 5게임 번호 30개 중 개수로 바꾼다 */
export const slotsOf = (percent: number) => (percent * SLOTS) / 100;

/** 고른 기간에 나온 번호는 뺀 번호에서 지운다. 기간을 바꾸거나 새 회차가 들어왔을 때 쓴다. */
export function keepAbsent(c: Conditions, draws: Draw[]): Conditions {
  const absent = absentNumbers(draws, c.exclude.period);
  const numbers = c.exclude.numbers.filter((n) => absent.includes(n));
  return numbers.length === c.exclude.numbers.length ? c : { ...c, exclude: { ...c.exclude, numbers } };
}

/** 저장된 값을 읽을 때 이상한 값은 처음 값으로 되돌린다. */
export function readConditions(raw: unknown): Conditions {
  const src = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, Record<string, unknown> | undefined>;
  const d = DEFAULT_CONDITIONS;
  const on = (k: ConditionKey) => (typeof src[k]?.on === 'boolean' ? (src[k]!.on as boolean) : d[k].on);
  const int = (v: unknown, min: number, max: number, def: number) =>
    Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : def;
  const ten = (v: unknown, max: number, def: number) => Math.round(int(v, 0, max, def) / 10) * 10;
  const period = (v: unknown): Period => PERIODS.find((p) => p === v) ?? 5;
  const list = Array.isArray(src.exclude?.numbers) ? (src.exclude!.numbers as unknown[]) : [];
  const numbers = [...new Set(list.filter((n): n is number => int(n, 1, 45, 0) > 0))].sort((a, b) => a - b);
  let min = int(src.sum?.min, SUM_MIN, SUM_MAX, d.sum.min);
  let max = int(src.sum?.max, SUM_MIN, SUM_MAX, d.sum.max);
  if (min > max) ({ min, max } = d.sum);
  return {
    hot: {
      on: on('hot'),
      period: period(src.hot?.period),
      mode: src.hot?.mode === 'ratio' ? 'ratio' : 'count',
      max: int(src.hot?.max, 1, 6, d.hot.max),
      percent: ten(src.hot?.percent, 100, d.hot.percent),
    },
    exclude: { on: on('exclude'), period: period(src.exclude?.period), numbers },
    prev: { on: on('prev'), percent: ten(src.prev?.percent, 50, d.prev.percent) },
    odd: { on: on('odd'), odd: int(src.odd?.odd, 0, 6, d.odd.odd) },
    sum: { on: on('sum'), min, max },
    low: { on: on('low'), low: int(src.low?.low, 0, 6, d.low.low) },
    pairs: { on: on('pairs'), max: int(src.pairs?.max, 0, 5, d.pairs.max) },
    decade: { on: on('decade'), max: int(src.decade?.max, 2, 6, d.decade.max) },
    ending: { on: on('ending'), max: int(src.ending?.max, 1, 5, d.ending.max) },
    past: { on: on('past') },
    view: { pattern: period(src.view?.pattern), analysis: period(src.view?.analysis) },
  };
}

/** 실제로 걸려 있는 조건. 제외수는 켜져 있어도 뺀 번호가 없으면 세지 않는다. */
export function activeKeys(c: Conditions): { number: ConditionKey[]; pattern: PatternKey[] } {
  return {
    number: NUMBER_KEYS.filter((k) => c[k].on && (k !== 'exclude' || c.exclude.numbers.length > 0)),
    pattern: PATTERN_KEYS.filter((k) => c[k].on),
  };
}

export function toRule(c: Conditions, draws: Draw[]): Rule {
  const rule: Rule = {};
  if (c.exclude.on && c.exclude.numbers.length > 0) rule.exclude = c.exclude.numbers;
  if (c.hot.on) {
    const numbers = hotNumbers(draws, c.hot.period).map((h) => h.number);
    rule.hot = c.hot.mode === 'ratio' ? { numbers, total: slotsOf(c.hot.percent) } : { numbers, max: c.hot.max };
  }
  if (c.prev.on) rule.prev = { numbers: draws[draws.length - 1].numbers, max: slotsOf(c.prev.percent) };
  if (c.odd.on) rule.odd = c.odd.odd;
  if (c.sum.on) rule.sum = { min: c.sum.min, max: c.sum.max };
  if (c.low.on) rule.low = c.low.low;
  if (c.pairs.on) rule.pairs = c.pairs.max;
  if (c.decade.on) rule.decade = c.decade.max;
  if (c.ending.on) rule.ending = c.ending.max;
  if (c.past.on) rule.past = new Set(draws.map((d) => comboKey(d.numbers)));
  return rule;
}

/** 원터치 자동조합과 분석 화면의 추천 조건. 언제나 최근 5회로 정한다. */
export function autoConditions(draws: Draw[]): Conditions {
  const s = getStats(draws, 5);
  const center = Math.round(s.sumAvg / 10) * 10;
  return {
    ...DEFAULT_CONDITIONS,
    hot: { ...DEFAULT_CONDITIONS.hot, on: s.hot.length > 0, max: 3 },
    prev: { on: true, percent: autoPrevPercent(draws) },
    odd: { on: true, odd: Math.min(4, Math.max(2, Math.round(s.odd / s.period))) },
    sum: { on: true, min: Math.max(SUM_MIN, center - 20), max: Math.min(SUM_MAX, center + 20) },
    pairs: { on: true, max: 1 },
    decade: { on: true, max: 2 },
    past: { on: true },
  };
}

/** 이전 회차 비율은 최대치라서 0부터 적는다 */
export const prevRange = (percent: number) => (percent === 0 ? '0%' : `0~${percent}%`);

/** 조건 하나를 이름표에 넣을 짧은 말로 */
export function describe(key: 'hot' | 'exclude' | 'prev' | 'odd' | 'sum', c: Conditions): string {
  switch (key) {
    case 'hot':
      return c.hot.mode === 'ratio' ? `자주 나온 ${c.hot.percent}%` : `자주 나온 ${c.hot.max}개`;
    case 'exclude':
      return `제외 ${c.exclude.numbers.length}개`;
    case 'prev':
      return `이전 ${prevRange(c.prev.percent)}`;
    case 'odd':
      return `홀짝 ${c.odd.odd}:${6 - c.odd.odd}`;
    case 'sum':
      return `${c.sum.min}~${c.sum.max}`;
  }
}

/** 뽑을 수 없을 때 무엇을 풀면 되는지 알려주는 말. 조건 이름은 Rule과 Conditions가 같다. */
export function adviceText(advice: Advice): { lead: string; names: string[] } {
  const names = advice.keys.map((k: RuleKey) => CONDITION_NAMES[k]);
  const which = names.length === 1 ? '이 조건을' : advice.kind === 'one' ? '이 중 하나만' : '이 조건들을 함께';
  return { lead: `${which} 끄거나 바꾸면 뽑을 수 있어요`, names };
}
