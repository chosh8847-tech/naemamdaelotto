// 검사 2: 조건을 모두 끄고 10만 게임을 뽑아 번호가 고르게 나오는지
import { expect, test } from 'vitest';
import { pick, randomBelow } from '../src/lib/engine.ts';

test('10만 게임에서 45개 번호가 고르게 나온다', () => {
  const counts = Array(46).fill(0);
  const GAMES = 100_000;
  for (let i = 0; i < GAMES / 5; i++) for (const g of pick({}, 5)) for (const n of g) counts[n]++;
  const expected = (GAMES * 6) / 45;
  const seen = counts.slice(1);
  // 비복원 추출이라 분산이 (1 - 6/45)배로 줄고, 통계량은 자유도 44의 카이제곱 분포를 따른다.
  const chi = seen.reduce((a, c) => a + (c - expected) ** 2 / expected, 0) * (44 / 39);
  const worst = Math.max(...seen.map((c) => Math.abs(c / expected - 1)));
  console.log(`기대 ${expected.toFixed(0)}회, 최소 ${Math.min(...seen)}회, 최대 ${Math.max(...seen)}회, 카이제곱 ${chi.toFixed(1)} (기준 96 미만)`);
  // 자유도 44에서 96을 넘을 확률은 약 10만분의 1
  expect(chi).toBeLessThan(96);
  expect(worst).toBeLessThan(0.05);
});

test('치우침 없는 난수: 0 이상 n 미만이 고르게 나온다', () => {
  const counts = Array(7).fill(0);
  for (let i = 0; i < 70_000; i++) counts[randomBelow(7)]++;
  for (const c of counts) expect(Math.abs(c - 10_000)).toBeLessThan(600);
});

test('드문 조건에서도 맞는 조합이 고르게 나온다', () => {
  // 합계 21~23의 4가지에서 1개씩, 빠짐없이 찾는 방법으로 뽑는다
  const counts = new Map<string, number>();
  for (let i = 0; i < 4000; i++) {
    const key = String(pick({ sum: { min: 21, max: 23 } }, 1, 0)[0]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  expect(counts.size).toBe(4);
  for (const c of counts.values()) expect(Math.abs(c - 1000)).toBeLessThan(170);
});
