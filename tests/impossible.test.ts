// 검사 3: 불가능한 조건에서 멈추지 않고 안내가 나오는지
import { expect, test } from 'vitest';
import data from '../src/data/draws.json';
import { adviceText, DEFAULT_CONDITIONS, readConditions, toRule, type Conditions } from '../src/lib/conditions.ts';
import { advise, isPossible, runJob, type Rule } from '../src/lib/engine.ts';
import { hotNumbers } from '../src/lib/stats.ts';

const draws = data.draws;
const timed = (rule: Rule) => {
  const start = performance.now();
  const result = runJob({ kind: 'draw', rule, count: 5 });
  return { ...result, ms: performance.now() - start };
};

test('합계 21~22에 짝수만 6개: 멈추지 않고 어느 조건을 풀지 알려준다', () => {
  const r = timed({ odd: 0, sum: { min: 21, max: 22 } });
  console.log(`안내까지 ${r.ms.toFixed(0)}ms`);
  expect(r.games).toEqual([]);
  expect(r.advice).toEqual({ kind: 'one', keys: ['odd', 'sum'] });
  expect(adviceText(r.advice!).names).toEqual(['홀짝 비율', '번호 합계']);
  expect(r.ms).toBeLessThan(5000);
});

test('다른 조건이 많이 켜져 있어도 안내대로 풀면 정말 뽑힌다', () => {
  const D = DEFAULT_CONDITIONS;
  const hot5 = hotNumbers(draws, 5).map((h) => h.number);
  const cases: Conditions[] = [
    { ...D, odd: { on: true, odd: 0 }, sum: { on: true, min: 21, max: 22 } },
    { ...D, hot: { ...D.hot, mode: 'ratio', percent: 100 } },
    { ...D, hot: { ...D.hot, mode: 'ratio', percent: 90 }, prev: { on: true, percent: 0 }, low: { on: true, low: 2 }, ending: { on: true, max: 1 } },
    { ...D, exclude: { on: true, period: 5, numbers: hot5 } },
    { ...D, exclude: { on: true, period: 20, numbers: Array.from({ length: 39 }, (_, i) => i + 1) } },
    { ...D, sum: { on: true, min: 255, max: 255 }, ending: { on: true, max: 1 }, low: { on: true, low: 6 } },
  ];
  const times: number[] = [];
  for (const c of cases) {
    const rule = toRule(c, draws);
    const r = timed(rule);
    times.push(Math.round(r.ms));
    expect(r.games).toEqual([]);
    expect(r.ms).toBeLessThan(10_000);
    const { kind, keys } = r.advice!;
    expect(keys.length).toBeGreaterThan(0);
    const groups = kind === 'one' ? keys.map((k) => [k]) : [keys];
    for (const g of groups) expect(isPossible(Object.fromEntries(Object.entries(rule).filter(([k]) => !g.includes(k as keyof Rule))))).toBe(true);
  }
  console.log(`안내까지 걸린 시간(ms): ${times.join(', ')}`);
}, 60_000);

test('하나만 풀어서는 안 되는 경우 함께 풀 조건을 알려준다', () => {
  // 합계 21(1~6)은 홀수 3개, 저 6개. 홀수 0과 저 0이 둘 다 막고 있고 합계만 풀면 된다.
  expect(advise({ odd: 0, low: 0, sum: { min: 21, max: 21 } })).toEqual({ kind: 'one', keys: ['sum'] });
  // 자주 나온 번호를 넣으면서 그 번호를 모두 빼면 둘 중 하나를 풀어야 한다
  const numbers = draws[draws.length - 1].numbers;
  expect(advise({ hot: { numbers, total: 3 }, exclude: numbers })).toEqual({ kind: 'one', keys: ['hot', 'exclude'] });
  expect(advise({ hot: { numbers, max: 3 }, exclude: numbers })).toEqual({ kind: 'one', keys: ['hot', 'exclude'] });
  const b = advise({ exclude: numbers, hot: { numbers, total: 3 }, odd: 0, low: 0, sum: { min: 21, max: 21 } });
  expect(b.kind).toBe('all');
  expect(b.keys.length).toBeGreaterThan(1);
});

test('저장된 조건이 망가져 있어도 처음 값으로 안전하게 읽는다', () => {
  expect(readConditions(null)).toEqual(DEFAULT_CONDITIONS);
  expect(readConditions({ sum: { on: 'x', min: 300, max: -1 }, hot: { period: 7, max: 99, mode: 1, percent: 101 }, view: { pattern: 3 } })).toEqual(DEFAULT_CONDITIONS);
  expect(readConditions({ prev: { on: true, percent: 0 } }).prev).toEqual({ on: true, percent: 0 });
});

test('1.2 버전에서 저장한 조건은 그대로 남고, 새로 생긴 값만 처음 값이 된다', () => {
  const old = {
    hot: { on: true, period: 10, max: 2 },
    exclude: { on: true, period: 5, numbers: [1, 42] },
    prev: { on: true, percent: 30 },
    odd: { on: true, odd: 0 },
    sum: { on: true, min: 95, max: 133 },
    low: { on: true, low: 5 },
    pairs: { on: false, max: 3 },
    decade: { on: true, max: 5 },
    ending: { on: true, max: 4 },
    past: { on: false },
  };
  expect(readConditions(old)).toEqual({ ...old, hot: { ...old.hot, mode: 'count', percent: 40 }, view: { pattern: 5, analysis: 5 } });
});
