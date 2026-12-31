// 검사 1: 번호 조건과 패턴 조건을 무작위로 섞은 묶음으로 5게임씩 뽑아 모든 조건을 지키는지
// 여기서는 앱의 검사 함수를 쓰지 않고, 요청문을 보고 따로 만든 검사로 확인한다.
import { expect, test } from 'vitest';
import data from '../src/data/draws.json';
import { autoConditions, DEFAULT_CONDITIONS, keepAbsent, toRule, type Conditions } from '../src/lib/conditions.ts';
import { pick, runJob } from '../src/lib/engine.ts';
import { absentNumbers, PERIODS } from '../src/lib/stats.ts';

const draws = data.draws;
const latest = draws[draws.length - 1];

function hotList(period: number): number[] {
  const c = Array(46).fill(0);
  for (let i = draws.length - period; i < draws.length; i++) for (const n of draws[i].numbers) c[n]++;
  const sorted = c.map((count, n) => ({ count, n })).filter((x) => x.count >= 2).sort((a, b) => b.count - a.count);
  const cut = sorted.length > 10 ? sorted[9].count : 2;
  return sorted.filter((x) => x.count >= cut).map((x) => x.n);
}

/** 한 게임 안에서 볼 수 있는 조건 */
function brokenRules(g: number[], c: Conditions): string[] {
  const bad: string[] = [];
  const count = (f: (n: number) => boolean) => g.filter(f).length;
  if (g.length !== 6 || new Set(g).size !== 6 || g.some((n) => !Number.isInteger(n) || n < 1 || n > 45)) bad.push('번호');
  if (g.some((n, i) => i > 0 && n < g[i - 1])) bad.push('순서');
  if (c.exclude.on && count((n) => c.exclude.numbers.includes(n)) > 0) bad.push('제외수');
  if (c.hot.on && c.hot.mode === 'count' && count((n) => hotList(c.hot.period).includes(n)) > c.hot.max) bad.push('자주 나온 번호');
  if (c.odd.on && count((n) => n % 2 !== 0) !== c.odd.odd) bad.push('홀짝');
  const sum = g[0] + g[1] + g[2] + g[3] + g[4] + g[5];
  if (c.sum.on && !(sum >= c.sum.min && sum <= c.sum.max)) bad.push('합계');
  if (c.low.on && count((n) => n < 23) !== c.low.low) bad.push('고저');
  if (c.pairs.on && count((n) => g.includes(n + 1)) > c.pairs.max) bad.push('연속');
  const bands = [[1, 9], [10, 19], [20, 29], [30, 39], [40, 45]];
  if (c.decade.on && bands.some(([a, b]) => count((n) => n >= a && n <= b) > c.decade.max)) bad.push('번호대');
  if (c.ending.on && [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].some((e) => count((n) => String(n).endsWith(String(e))) > c.ending.max)) bad.push('끝수');
  if (c.past.on && draws.some((d) => d.numbers.join() === g.join())) bad.push('지난 1등');
  return bad;
}

const prevInAll = (games: number[][]) => games.flat().filter((n) => latest.numbers.includes(n)).length;
const hotInAll = (games: number[][], period: number) => games.flat().filter((n) => hotList(period).includes(n)).length;

/** 5게임을 통틀어 봐야 하는 조건까지 모두. 10%가 3개다. */
function broken(games: number[][], c: Conditions): string[] {
  const bad = games.flatMap((g) => brokenRules(g, c));
  if (games.length !== 5) bad.push('5게임이 아님');
  if (new Set(games.map(String)).size !== games.length) bad.push('같은 게임');
  if (c.hot.on) {
    const hots = hotInAll(games, c.hot.period);
    if (c.hot.mode === 'ratio' ? hots !== (c.hot.percent / 10) * 3 : hots < 1) bad.push(`자주 나온 번호 합 ${hots}`);
  }
  if (c.prev.on && prevInAll(games) > (c.prev.percent / 10) * 3) bad.push(`이전 회차 합 ${prevInAll(games)}`);
  return bad;
}

const D = DEFAULT_CONDITIONS;
const off: Conditions = {
  ...D,
  hot: { ...D.hot, on: false },
  odd: { ...D.odd, on: false },
  sum: { ...D.sum, on: false },
  pairs: { ...D.pairs, on: false },
  decade: { ...D.decade, on: false },
  past: { on: false },
};
const ratio = (percent: number, period: Conditions['hot']['period'] = 5): Conditions['hot'] => ({ ...D.hot, on: true, period, mode: 'ratio', percent });

test('번호 조건과 패턴 조건을 무작위로 섞은 묶음 400가지: 두 쪽 조건을 한꺼번에 모두 지킨다', () => {
  const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
  const coin = () => Math.random() < 0.6;
  const tens = (max: number) => any(Array.from({ length: max / 10 + 1 }, (_, i) => i * 10));
  let made = 0;
  let impossible = 0;
  let ratios = 0;
  let mixed = 0;
  while (made < 400) {
    const period = any(PERIODS);
    const absent = absentNumbers(draws, period);
    const [min, max] = any([[100, 140], [120, 160], [140, 180], [100, 180]]);
    const c: Conditions = {
      ...D,
      hot: { on: coin(), period: any(PERIODS), mode: any(['count', 'ratio']), max: any([1, 2, 3, 4, 5, 6]), percent: tens(100) },
      exclude: { on: coin(), period, numbers: any([absent, absent.filter(() => Math.random() < 0.3)]) },
      prev: { on: coin(), percent: tens(50) },
      odd: { on: coin(), odd: any([1, 2, 3, 4, 5]) },
      sum: { on: coin(), min, max },
      low: { on: coin(), low: any([2, 3, 4]) },
      pairs: { on: coin(), max: any([0, 1, 2]) },
      decade: { on: coin(), max: any([2, 3, 4]) },
      ending: { on: coin(), max: any([1, 2, 3]) },
      past: { on: coin() },
    };
    const games = pick(toRule(c, draws), 5);
    if (games.length === 0) {
      impossible++;
      continue;
    }
    const together = (c.hot.on && c.hot.mode === 'ratio') || c.prev.on;
    // 합친 개수를 정하지 않았으면 맞는 조합이 모자랄 때 5게임보다 적을 수 있다
    const bad = broken(games, c).filter((b) => together || b !== '5게임이 아님');
    if (bad.length > 0) expect(bad, JSON.stringify({ c, games })).toEqual([]);
    made++;
    if (c.hot.on && c.hot.mode === 'ratio') ratios++;
    if (c.hot.on && c.hot.mode === 'ratio' && c.prev.on) mixed++;
  }
  console.log(`통과 ${made}묶음 (비율 ${ratios}, 비율과 이전 회차 함께 ${mixed}), 불가능해서 뽑지 않은 묶음 ${impossible}`);
}, 60_000);

const bundles: Record<string, Conditions> = {
  '처음 상태': D,
  '모두 끔': off,
  '원터치와 추천 조건': autoConditions(draws),
  '비율과 처음 패턴': { ...D, hot: ratio(40), prev: { on: true, percent: 30 } },
  '모두 켬': {
    ...D,
    hot: { ...D.hot, period: 10, max: 4 },
    exclude: { on: true, period: 5, numbers: absentNumbers(draws, 5).slice(0, 6) },
    prev: { on: true, percent: 20 },
    low: { on: true, low: 3 },
    ending: { on: true, max: 2 },
  },
  '안 나온 번호를 모두 뺌': { ...off, exclude: { on: true, period: 5, numbers: absentNumbers(draws, 5) }, prev: { on: true, percent: 40 } },
};

test.each(Object.entries(bundles))('조건 묶음 5게임씩 500번: %s', (_, c) => {
  const rule = toRule(c, draws);
  for (let i = 0; i < 500; i++) {
    const games = pick(rule, 5);
    const bad = broken(games, c);
    if (bad.length > 0) expect(bad, games.join(' / ')).toEqual([]);
  }
});

test.each([0, 10, 40, 70, 100])('자주 나온 번호 비율 %i%%: 5게임을 합친 개수가 늘 정확하고 나누는 방법은 무작위다', (percent) => {
  const c = { ...off, hot: ratio(percent, 10) };
  const splits = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const games = pick(toRule(c, draws), 5);
    const bad = broken(games, c);
    if (bad.length > 0) expect(bad, games.join(' / ')).toEqual([]);
    splits.add(games.map((g) => hotInAll([g], 10)).join());
  }
  if (percent === 0 || percent === 100) expect(splits.size).toBe(1);
  else expect(splits.size).toBeGreaterThan(5);
});

test('개수로 정하기: 0개인 게임도 나오고, 5게임을 합치면 늘 1개 이상이다', () => {
  const c: Conditions = { ...off, hot: { ...D.hot, max: 1 } };
  const each = new Set<number>();
  for (let i = 0; i < 2000; i++) {
    const games = pick(toRule(c, draws), 5);
    expect(hotInAll(games, 5)).toBeGreaterThan(0);
    for (const g of games) each.add(hotInAll([g], 5));
  }
  expect([...each].sort()).toEqual([0, 1]);
});

test.each([10, 30, 50])('이전 회차 최대 %i%%: 0개부터 최대까지 똑같은 기회로 나오고 넘지 않는다', (percent) => {
  const max = (percent / 10) * 3;
  const seen = Array(max + 1).fill(0);
  const times = 200 * (max + 1);
  for (let i = 0; i < times; i++) {
    const games = pick(toRule({ ...off, prev: { on: true, percent } }, draws), 5);
    expect(games).toHaveLength(5);
    seen[prevInAll(games)]++;
  }
  expect(seen).toHaveLength(max + 1);
  // 저마다 200번쯤. 우연히 벗어나기 어려운 넓이(표준편차의 6배)로 본다
  for (const n of seen) expect(Math.abs(n - 200)).toBeLessThan(6 * Math.sqrt(200));
  console.log(`최대 ${max}개: ${seen.join(' ')}`);
});

test('이전 회차 0%: 하나도 넣지 않는다', () => {
  for (let i = 0; i < 300; i++) expect(prevInAll(pick(toRule({ ...D, prev: { on: true, percent: 0 } }, draws), 5))).toBe(0);
});

test('정한 이전 회차 개수가 안 맞으면 범위 안의 다른 개수로 뽑는다', () => {
  // 이전 회차 번호를 모두 빼면 0개만 가능하다. 최대 15개로 두어도 언제나 뽑혀야 한다.
  const rule = { exclude: latest.numbers, prev: { numbers: latest.numbers, max: 15 } };
  for (let i = 0; i < 200; i++) {
    const games = pick(rule, 5);
    expect(games).toHaveLength(5);
    expect(prevInAll(games)).toBe(0);
  }
});

test('제외수 목록에는 그 기간에 나온 번호가 하나도 없고, 안 나온 번호는 모두 있다', () => {
  for (let end = 21; end <= draws.length; end++) {
    const list = draws.slice(0, end);
    for (const period of PERIODS) {
      const appeared = new Set(list.slice(end - period).flatMap((d) => d.numbers));
      const absent = absentNumbers(list, period);
      if (absent.some((n) => appeared.has(n)) || absent.length + appeared.size !== 45) expect.fail(`${end}회, 최근 ${period}회`);
    }
  }
  // 보너스로만 나온 번호는 안 나온 번호로 본다
  const bonusOnly = draws.slice(-5).map((d) => d.bonus).filter((b) => !draws.slice(-5).some((d) => d.numbers.includes(b)));
  for (const b of bonusOnly) expect(absentNumbers(draws, 5)).toContain(b);
});

test('기간을 바꾸거나 새 회차가 들어오면, 나온 번호는 뺀 번호에서 지워진다', () => {
  const before = draws.slice(0, -1);
  const five = absentNumbers(before, 5);
  const c: Conditions = { ...D, exclude: { on: true, period: 5, numbers: five } };
  expect(keepAbsent(c, before)).toBe(c);
  const wider = keepAbsent({ ...c, exclude: { ...c.exclude, period: 20 } }, before);
  expect(wider.exclude.numbers).toEqual(absentNumbers(before, 20));
  const added = keepAbsent(c, draws).exclude.numbers;
  expect(added).toEqual(five.filter((n) => !latest.numbers.includes(n) && absentNumbers(draws, 5).includes(n)));
  expect(added.length).toBeLessThan(five.length);
});

test('빠짐없이 찾는 방법으로만 뽑아도 조건을 지키고 5게임이 서로 다르다', () => {
  for (const c of [bundles['모두 켬'], bundles['비율과 처음 패턴'], D]) {
    for (let i = 0; i < 3; i++) expect(broken(pick(toRule(c, draws), 5, 0), c)).toEqual([]);
  }
});

test('빠짐없이 찾은 개수가 이론값과 같다', () => {
  // 합계 21은 1~6뿐, 합계 21~23은 1+1+2=4가지(6을 1개로 나누는 분할 수)
  expect(pick({ sum: { min: 21, max: 21 } }, 100, 0)).toEqual([[1, 2, 3, 4, 5, 6]]);
  expect(pick({ sum: { min: 21, max: 23 } }, 100, 0)).toHaveLength(4);
  // 번호 12개만 남기면 924가지
  const exclude = Array.from({ length: 33 }, (_, i) => i + 13);
  expect(pick({ exclude }, 924, 0)).toHaveLength(924);
  // 1게임에 자주 나온 번호 6개를 모두 넣는 방법은 1가지
  expect(pick({ hot: { numbers: latest.numbers, total: 6 } }, 1, 0)).toEqual([latest.numbers]);
  // 2게임에 11개면 6개와 5개로만 나뉜다
  const two = pick({ hot: { numbers: latest.numbers, total: 11 } }, 2, 0).map((g) => g.filter((n) => latest.numbers.includes(n)).length);
  expect(two.sort()).toEqual([5, 6]);
});

test('조합이 모자란 쪽을 피해 나누는 방법을 찾아낸다', () => {
  // 번호 6개뿐인 묶음으로 5게임을 가득 채울 수는 없다. 한 게임만 6개, 나머지는 5개 이하라서 29는 불가능, 26은 가능하다.
  expect(pick({ hot: { numbers: latest.numbers, total: 27 } }, 5)).toEqual([]);
  const games = pick({ hot: { numbers: latest.numbers, total: 26 } }, 5);
  expect(games.map((g) => g.filter((n) => latest.numbers.includes(n)).length).sort()).toEqual([5, 5, 5, 5, 6]);
});

test('맞는 조합이 5개보다 적으면 있는 만큼만 돌려준다', () => {
  const sum = { min: 21, max: 22 };
  const r = runJob({ kind: 'draw', rule: { sum }, count: 5 });
  expect(r.games.map(String).sort()).toEqual(['1,2,3,4,5,6', '1,2,3,4,5,7']);
  expect(r.advice).toBeUndefined();
  // 비율이나 이전 회차가 켜져 있으면 5게임을 다 만들어야 하므로 뽑지 않고 안내한다
  const prev = runJob({ kind: 'draw', rule: { sum, prev: { numbers: latest.numbers, max: 0 } }, count: 5 });
  expect(prev).toEqual({ games: [], advice: { kind: 'one', keys: ['sum', 'prev'] } });
  const hot = runJob({ kind: 'draw', rule: { sum, hot: { numbers: latest.numbers, total: 0 } }, count: 5 });
  expect(hot).toEqual({ games: [], advice: { kind: 'one', keys: ['sum', 'hot'] } });
});

test('원터치는 맞는 조합이 없을 때만 합계를 10씩 넓힌다', () => {
  const normal = runJob({ kind: 'auto', rule: toRule(autoConditions(draws), draws), count: 5 });
  expect(normal.games).toHaveLength(5);
  expect(normal.widenedSum).toBeUndefined();
  // 짝수만 6개의 가장 작은 합은 42. 21~22에서 시작하면 두 번 넓혀 21~42가 된다.
  const wide = runJob({ kind: 'auto', rule: { odd: 0, sum: { min: 21, max: 22 } }, count: 5 });
  expect(wide.widenedSum).toEqual({ min: 21, max: 42 });
  expect(wide.games).toEqual([[2, 4, 6, 8, 10, 12]]);
});
