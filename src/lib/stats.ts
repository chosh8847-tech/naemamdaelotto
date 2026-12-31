// 지난 회차 통계. 보너스 번호는 넣지 않는다.
import type { Draw } from './data.ts';
import { decadeOf, LOW_MAX } from './engine.ts';

export const PERIODS = [5, 10, 15, 20] as const;
export type Period = (typeof PERIODS)[number];

export interface Counted {
  number: number;
  count: number;
}

/** 최신 회차부터 거꾸로 n회. 최신이 맨 앞. */
export const recent = (draws: Draw[], n: number): Draw[] => draws.slice(-n).reverse();

export const sumOf = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
export const oddCount = (numbers: number[]) => numbers.filter((n) => n % 2 === 1).length;
export const pairCount = (sorted: number[]) => sorted.filter((n, i) => i > 0 && n === sorted[i - 1] + 1).length;

export const lowCount = (numbers: number[]) => numbers.filter((n) => n <= LOW_MAX).length;
/** 같은 묶음에 가장 많이 든 개수 */
const most = (numbers: number[], group: (n: number) => number) =>
  Math.max(...numbers.map((n) => numbers.filter((m) => group(m) === group(n)).length));
export const decadeMost = (numbers: number[]) => most(numbers, decadeOf);
export const endingMost = (numbers: number[]) => most(numbers, (n) => n % 10);

/** 기간에 나온 번호와 횟수.많이 나온 순서, 같으면 작은 번호부터. */
export function countNumbers(draws: Draw[]): Counted[] {
  const counts = new Map<number, number>();
  for (const d of draws) for (const n of d.numbers) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([number, count]) => ({ number, count })).sort((a, b) => b.count - a.count || a.number - b.number);
}

/** 2번 이상 나온 번호를 많이 나온 순서로 10개. 10번째와 횟수가 같은 번호는 모두 넣는다. */
export function hotNumbers(draws: Draw[], period: number): Counted[] {
  const list = countNumbers(recent(draws, period)).filter((c) => c.count >= 2);
  return list.length <= 10 ? list : list.filter((c) => c.count >= list[9].count);
}

/** 기간에 한 번도 안 나온 번호. 보너스로만 나온 번호는 안 나온 번호로 본다. */
export function absentNumbers(draws: Draw[], period: number): number[] {
  const appeared = new Set(recent(draws, period).flatMap((d) => d.numbers));
  return Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !appeared.has(n));
}

/** 최근 20회가 각각 바로 전 회차와 겹친 개수의 평균을 6으로 나눈 비율. 10% 단위로 반올림해 10~30%로 맞춘다. */
export function autoPrevPercent(draws: Draw[]): number {
  const from = Math.max(1, draws.length - 20);
  let total = 0;
  for (let i = from; i < draws.length; i++) {
    total += draws[i].numbers.filter((n) => draws[i - 1].numbers.includes(n)).length;
  }
  const slots = (draws.length - from) * 6;
  return Math.min(30, Math.max(10, Math.round((total * 10) / slots) * 10));
}

export interface Stats {
  period: number;
  total: number;
  hot: Counted[];
  odd: number;
  even: number;
  low: number;
  high: number;
  sumMin: number;
  sumMax: number;
  sumAvg: number;
  /** 연속번호가 나온 회차 수 */
  consecutiveRounds: number;
  /** 1~9, 10~19, 20~29, 30~39, 40~45 */
  decades: number[];
}

export function getStats(draws: Draw[], period: number): Stats {
  const list = recent(draws, period);
  const all = list.flatMap((d) => d.numbers);
  const sums = list.map((d) => sumOf(d.numbers));
  const decades = [0, 0, 0, 0, 0];
  for (const n of all) decades[decadeOf(n)]++;
  const odd = oddCount(all);
  const low = all.filter((n) => n <= LOW_MAX).length;
  return {
    period: list.length,
    total: all.length,
    hot: hotNumbers(draws, period),
    odd,
    even: all.length - odd,
    low,
    high: all.length - low,
    sumMin: Math.min(...sums),
    sumMax: Math.max(...sums),
    sumAvg: sumOf(sums) / sums.length,
    consecutiveRounds: list.filter((d) => pairCount(d.numbers) > 0).length,
    decades,
  };
}
