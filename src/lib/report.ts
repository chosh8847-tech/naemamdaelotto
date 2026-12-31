// 분석 글. 문장 틀에 계산한 숫자만 끼워 넣는다. 360px 폰에서도 한 문장이 한 줄에 들어가게 짧게 쓴다.
import type { Draw } from './data.ts';
import { getStats, type Stats } from './stats.ts';

export const DECADE_NAMES = ['1번대', '10번대', '20번대', '30번대', '40번대'];

export interface Report {
  title: string;
  lines: string[];
}

export const one = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** 숫자를 소리 내어 읽었을 때 받침이 있는지에 따라 말끝을 고른다. */
const is = (text: string) => text + ('013678'.includes(text[text.length - 1]) ? '이에요' : '예요');

/** 가장 많이 나온 번호들. 많으면 앞 2개만 쓰고 나머지는 개수로. */
function top(s: Stats): string {
  if (s.hot.length === 0) return '두 번 이상 나온 번호는 없어요';
  const count = s.hot[0].count;
  const list = s.hot.filter((h) => h.count === count).map((h) => h.number);
  if (list.length === 1) return `${list[0]}번이 ${count}회로 가장 많이 나왔어요`;
  return list.length <= 3
    ? `${list.join(', ')}번이 ${count}회씩 가장 많아요`
    : `${list.slice(0, 2).join(', ')}번 등 ${list.length}개가 ${count}회씩 최다예요`;
}

function decades(s: Stats, value: number): string {
  const list = DECADE_NAMES.filter((_, i) => s.decades[i] === value).map((n) => n.replace('번대', ''));
  return `${list.join(', ')}번대가 ${value}개${list.length > 1 ? '씩' : ''}`;
}
const even = (s: Stats) => Math.max(...s.decades) === Math.min(...s.decades);
const evenText = (s: Stats) => `번호대마다 ${s.decades[0]}개씩 고르게 나왔어요`;
const mostDecade = (s: Stats) => (even(s) ? evenText(s) : `${decades(s, Math.max(...s.decades))}로 가장 많아요`.replace('씩로', '씩'));
const leastDecade = (s: Stats) => (even(s) ? evenText(s) : `${decades(s, Math.min(...s.decades))}로 가장 적어요`.replace('씩로', '씩'));

const compare = (a: number, b: number, nameA: string, nameB: string) =>
  a === b ? '똑같아요' : `${a > b ? nameA : nameB}가 더 많아요`;
const oddEven = (s: Stats) => `홀수 ${s.odd}개, 짝수 ${s.even}개로 ${compare(s.odd, s.even, '홀수', '짝수')}`;
const oddEvenOf = (s: Stats) => `번호 ${s.total}개 중 홀수 ${s.odd}개, 짝수 ${s.even}개예요`;
const lowHigh = (s: Stats) => `1~22는 ${s.low}개, 23~45는 ${s.high}개예요`;
const lowHighWord = (s: Stats) => `낮은 번호 ${s.low}개, 높은 번호 ${s.high}개예요`;
const sum = (s: Stats) => `합계는 ${s.sumMin}~${s.sumMax}, 평균 ${is(one(s.sumAvg))}`;
const sumRange = (s: Stats) => `합계는 최소 ${s.sumMin}, 최대 ${is(String(s.sumMax))}`;
const none = (s: Stats) => `${s.period}회 동안 연속번호는 없었어요`;
const pairs = (s: Stats) => (s.consecutiveRounds === 0 ? none(s) : `연속번호는 ${s.period}회 중 ${s.consecutiveRounds}회 나왔어요`);
const pairsAlso = (s: Stats) => (s.consecutiveRounds === 0 ? none(s) : `${s.period}회 중 ${s.consecutiveRounds}회에 연속번호가 있어요`);

type Template = (s: Stats) => Report;

export const TEMPLATES: Template[] = [
  (s) => ({ title: top(s), lines: [oddEven(s), lowHigh(s), sum(s), pairs(s), mostDecade(s)] }),
  (s) => ({ title: `합계 평균은 ${is(one(s.sumAvg))}`, lines: [sumRange(s), top(s), oddEvenOf(s), lowHighWord(s), pairsAlso(s), leastDecade(s)] }),
  (s) => ({ title: mostDecade(s), lines: [top(s), lowHigh(s), oddEvenOf(s), pairs(s), sum(s)] }),
  (s) => ({ title: oddEven(s), lines: [lowHighWord(s), top(s), pairsAlso(s), sum(s), leastDecade(s)] }),
];

/** 회차와 기간마다 다른 틀을 쓴다. 같은 회차, 같은 기간이면 늘 같은 글이 나온다. */
export function writeReport(draws: Draw[], period: number): Report {
  const latest = draws[draws.length - 1].round;
  return TEMPLATES[(latest + period / 5) % TEMPLATES.length](getStats(draws, period));
}
