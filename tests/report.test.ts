// 검사 5: 분석 글의 숫자가 계산 결과와 같은지
// 글에서 숫자를 읽어 내어, 여기서 따로 계산한 값과 하나씩 대조한다.
import { expect, test } from 'vitest';
import data from '../src/data/draws.json';
import { autoConditions } from '../src/lib/conditions.ts';
import type { Draw } from '../src/lib/data.ts';
import { TEMPLATES, writeReport } from '../src/lib/report.ts';
import { autoPrevPercent, decadeMost, endingMost, getStats, hotNumbers, lowCount } from '../src/lib/stats.ts';

const all: Draw[] = data.draws;
const BANDS: Record<string, [number, number]> = { '1번대': [1, 9], '10번대': [10, 19], '20번대': [20, 29], '30번대': [30, 39], '40번대': [40, 45] };

function recount(draws: Draw[], period: number) {
  const list = draws.slice(draws.length - period);
  const nums: number[] = [];
  const sums: number[] = [];
  let consecutive = 0;
  for (const d of list) {
    nums.push(...d.numbers);
    sums.push(d.numbers.reduce((a, b) => a + b));
    if (d.numbers.some((n) => d.numbers.includes(n + 1))) consecutive++;
  }
  const times = (n: number) => nums.filter((x) => x === n).length;
  const topCount = Math.max(...nums.map(times));
  return {
    total: nums.length,
    odd: nums.filter((n) => n % 2).length,
    even: nums.filter((n) => !(n % 2)).length,
    low: nums.filter((n) => n <= 22).length,
    high: nums.filter((n) => n >= 23).length,
    min: Math.min(...sums),
    max: Math.max(...sums),
    avg: (sums.reduce((a, b) => a + b) / period).toFixed(1).replace(/\.0$/, ''),
    consecutive,
    topCount,
    tops: [...new Set(nums)].filter((n) => times(n) === topCount).sort((a, b) => a - b),
    bands: Object.fromEntries(Object.entries(BANDS).map(([k, [a, b]]) => [k, nums.filter((n) => n >= a && n <= b).length])),
  };
}

test('틀이 3가지 이상이다', () => expect(TEMPLATES.length).toBeGreaterThanOrEqual(3));

test('모든 틀 x 모든 기간 x 여러 회차: 글 속 숫자가 모두 계산 결과와 같다', () => {
  let texts = 0;
  for (let end = 25; end <= all.length; end += end > all.length - 30 ? 1 : 13) {
    const draws = all.slice(0, end);
    for (const period of [5, 10, 15, 20]) {
      const r = recount(draws, period);
      TEMPLATES.forEach((template, i) => {
        const report = template(getStats(draws, period));
        let text = [report.title, ...report.lines].join(' / ');
        const where = `틀 ${i + 1}, ${end}회, 최근 ${period}회: ${text}`;
        texts++;

        // 찾은 문장을 대조한 뒤 지운다. 끝에 숫자가 남으면 확인하지 못한 숫자가 있다는 뜻이다.
        const take = (re: RegExp, check: (m: RegExpMatchArray) => void, required = true) => {
          const found = [...text.matchAll(re)];
          if (required) expect(found.length, `${re} / ${where}`).toBeGreaterThan(0);
          for (const m of found) {
            check(m);
            text = text.replace(m[0], ' ');
          }
        };
        const eq = (a: unknown, b: unknown) => expect(String(a), where).toBe(String(b));

        const v = Object.values(r.bands);
        const named = (value: number) => Object.keys(r.bands).filter((k) => r.bands[k] === value).map((k) => k.replace('번대', '')).join(', ') + '번대';
        const level = Math.max(...v) === Math.min(...v);
        take(/((?:\d+, )*\d+번대)가 (\d+)개씩?(?:로)? 가장 (많|적)/g, (m) => {
          const value = m[3] === '많' ? Math.max(...v) : Math.min(...v);
          eq(m[2], value);
          eq(m[1], named(value));
        }, !level);
        take(/번호대마다 (\d+)개씩/g, (m) => expect(v.every((b) => b === Number(m[1]))).toBe(true), level);
        take(/((?:\d+, )*\d+)번(?: 등 (\d+)개가|이) (\d+)회(?:로|씩) (?:가장 많|최다)/g, (m) => {
          eq(m[1], r.tops.slice(0, r.tops.length > 3 ? 2 : 3).join(', '));
          eq(m[2] ?? 'x', r.tops.length > 3 ? r.tops.length : 'x');
          eq(m[3], r.topCount);
        }, r.topCount >= 2);
        if (r.topCount < 2) expect(text).toContain('두 번 이상 나온 번호는 없어요');

        take(/1~22는 (\d+)개, 23~45는 (\d+)개|낮은 번호 (\d+)개, 높은 번호 (\d+)개/g, (m) => (eq(m[1] ?? m[3], r.low), eq(m[2] ?? m[4], r.high)));
        take(/홀수 (\d+)개, 짝수 (\d+)개/g, (m) => (eq(m[1], r.odd), eq(m[2], r.even)));
        take(/번호 (\d+)개 중/g, (m) => eq(m[1], r.total), false);
        take(/합계는 (?:최소 )?(\d+)(?:~|, 최대 )(\d+)/g, (m) => (eq(m[1], r.min), eq(m[2], r.max)));
        take(/평균(?:은)? (\d+(?:\.\d)?)/g, (m) => eq(m[1], r.avg));
        take(/(\d+)회 중 (\d+)회/g, (m) => (eq(m[1], period), eq(m[2], r.consecutive)), r.consecutive > 0);
        take(/(\d+)회 동안 연속번호는 없/g, (m) => (eq(m[1], period), eq(r.consecutive, 0)), r.consecutive === 0);
        expect(text, `확인하지 못한 숫자가 남음 / ${where}`).not.toMatch(/\d/);

        // 비교하는 말도 맞는지
        const full = where;
        if (full.includes('홀수가 더 많아요')) expect(r.odd).toBeGreaterThan(r.even);
        if (full.includes('짝수가 더 많아요')) expect(r.even).toBeGreaterThan(r.odd);
        if (full.includes('똑같아요')) expect(r.odd).toBe(r.even);
      });
    }
  }
  console.log(`분석 글 ${texts}개의 숫자를 모두 대조함`);
});

test('자주 나온 번호: 2번 이상, 10개, 10번째와 같은 횟수는 모두 포함', () => {
  const make = (rounds: number[][]) => rounds.map((numbers, i) => ({ round: i + 1, date: '', numbers, bonus: 45 }));
  const r = (a: number) => [a, a + 1, a + 2, a + 3, a + 4, a + 5];
  // 1~6은 3번, 7~12는 2번. 10번째가 2번이므로 12개 모두 포함. 보너스 45는 세지 않는다.
  const draws = make([r(1), r(1), r(1), r(7), r(7)]);
  expect(hotNumbers(draws, 5).map((h) => h.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  expect(hotNumbers(make([r(1), r(7), r(13), r(19), r(25)]), 5)).toEqual([]);
});

test('이전 회차 자동 비율: 겹친 개수 평균을 6으로 나눠 10% 단위 반올림, 10~30%', () => {
  let total = 0;
  for (let i = all.length - 20; i < all.length; i++) total += all[i].numbers.filter((n) => all[i - 1].numbers.includes(n)).length;
  expect(autoPrevPercent(all)).toBe(Math.min(30, Math.max(10, Math.round((total / 20 / 6) * 10) * 10)));
  const same = all.slice(0, 21).map((d) => ({ ...d, numbers: [1, 2, 3, 4, 5, 6] }));
  expect(autoPrevPercent(same)).toBe(30);
  const never = same.map((d, i) => ({ ...d, numbers: i % 2 ? [1, 2, 3, 4, 5, 6] : [11, 12, 13, 14, 15, 16] }));
  expect(autoPrevPercent(never)).toBe(10);
});

test('추천 조건이 규칙대로다', () => {
  const r = recount(all, 5);
  const c = autoConditions(all);
  const center = Math.round(Number(r.avg) / 10) * 10;
  expect(c.sum).toEqual({ on: true, min: center - 20, max: center + 20 });
  expect(c.odd.odd).toBe(Math.min(4, Math.max(2, Math.round(r.odd / 5))));
  expect(c.prev).toEqual({ on: true, percent: autoPrevPercent(all) });
  expect(c.hot).toMatchObject({ on: true, period: 5, mode: 'count', max: 3 });
  console.log(JSON.stringify([5, 10, 15, 20].map((p) => writeReport(all, p)), null, 1));
});

test('회차별 보기에 쓰는 값이 맞다', () => {
  for (const { numbers } of all) {
    const g = (f: (n: number) => string) => Math.max(...numbers.map((n) => numbers.filter((m) => f(m) === f(n)).length));
    expect(decadeMost(numbers)).toBe(g((n) => String(n).padStart(2, '0')[0]));
    expect(endingMost(numbers)).toBe(g((n) => String(n).slice(-1)));
    expect(lowCount(numbers)).toBe(numbers.filter((n) => n < 23).length);
  }
});
