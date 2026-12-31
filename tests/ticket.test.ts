// 검사 4: 등수 계산과 QR 해석, 그리고 데이터 검사
import { expect, test } from 'vitest';
import data from '../src/data/draws.json';
import { findProblems, mergeNewDraws, nextRound } from '../src/lib/data.ts';
import { parseQr, rankOf } from '../src/lib/ticket.ts';

const draws = data.draws;
const d1204 = draws[1203];

test('데이터: 확인용 회차와 전체 검사', () => {
  expect(d1204).toMatchObject({ round: 1204, numbers: [8, 16, 28, 30, 31, 44], bonus: 27 });
  expect(draws[1255]).toMatchObject({ round: 1256, numbers: [9, 10, 15, 21, 23, 40], bonus: 28 });
  expect(findProblems(draws)).toEqual([]);
  expect(data.sample).toBe(false);
});

test.each([
  [[8, 16, 28, 30, 31, 44], 1],
  [[8, 16, 28, 30, 31, 27], 2],
  [[8, 16, 28, 30, 31, 45], 3],
  [[8, 16, 28, 30, 1, 27], 4],
  [[8, 16, 28, 30, 1, 2], 4],
  [[8, 16, 28, 1, 2, 27], 5],
  [[8, 16, 1, 2, 3, 27], 0],
  [[1, 2, 3, 4, 5, 6], 0],
])('등수: %j → %i등(0은 낙첨)', (game, rank) => {
  expect(rankOf(game, d1204)).toBe(rank);
});

const A = '081628303144';
const B = '010203040506';
const EMPTY = '000000000000';
const ok = (round: number, ...games: number[][]) => ({ ok: true, ticket: { round, games } });
const gA = [8, 16, 28, 30, 31, 44];
const gB = [1, 2, 3, 4, 5, 6];

test('QR: 여러 모양의 용지를 읽는다', () => {
  const tail = '1234567890';
  expect(parseQr(`http://m.dhlottery.co.kr/?v=1204q${A}q${B}q${A}q${B}q${A}${tail}`)).toEqual(ok(1204, gA, gB, gA, gB, gA));
  expect(parseQr(`http://qr.dhlottery.co.kr/?v=1204m${A}n${EMPTY}n${EMPTY}n${EMPTY}n${EMPTY}${tail}`)).toEqual(ok(1204, gA));
  expect(parseQr(`https://www.dhlottery.co.kr/qr.do?method=winQr&v=0900s${B}q${A}`)).toEqual(ok(900, gB, gA));
  expect(parseQr(`  m.dhlottery.co.kr/?V=1204Q${A}\n`)).toEqual(ok(1204, gA));
  expect(parseQr(`http://m.dhlottery.co.kr/?v=1204q443130281608&x=1`)).toEqual(ok(1204, gA));
});

test('QR: 로또 용지가 아닌 것', () => {
  for (const t of ['', 'hello', 'https://example.com/?v=1204q' + A, 'https://dhlottery.co.kr.evil.com/?v=1204q' + A, 'http://m.dhlottery.co.kr/?pd=a123', '8801234567890']) {
    expect(parseQr(t), t).toEqual({ ok: false, reason: 'not-lotto' });
  }
});

test('QR: 용지 같지만 읽을 수 없는 것', () => {
  const bad = ['', '1204', '12q' + A, '0000q' + A, '1204q0816', `1204q${EMPTY}q${EMPTY}`, '1204q081628303146', '1204q080828303144', '1204q001628303144', '%E0%A4%A', `1204${`q${A}`.repeat(6)}`];
  for (const v of bad) expect(parseQr('http://m.dhlottery.co.kr/?v=' + v), v).toEqual({ ok: false, reason: 'unreadable' });
});

test('데이터 검사가 문제를 찾아낸다', () => {
  const copy = () => structuredClone(draws.slice(0, 5));
  const change = (f: (d: typeof draws) => void) => {
    const d = copy();
    f(d);
    return findProblems(d).length;
  };
  expect(findProblems(copy())).toEqual([]);
  expect(findProblems([])).not.toEqual([]);
  expect(change((d) => d.splice(2, 1))).toBeGreaterThan(0);
  expect(change((d) => (d[1].numbers[5] = 46))).toBeGreaterThan(0);
  expect(change((d) => (d[1].numbers[1] = d[1].numbers[0]))).toBeGreaterThan(0);
  expect(change((d) => (d[1].bonus = d[1].numbers[0]))).toBeGreaterThan(0);
  expect(change((d) => (d[1].date = '2002-13-40'))).toBeGreaterThan(0);
  expect(change((d) => (d[1].date = d[0].date))).toBeGreaterThan(0);
});

test('새 데이터는 이어지는 정상 회차만 추가한다', () => {
  const base = draws.slice(0, 10);
  expect(mergeNewDraws(base, draws.slice(0, 12))).toEqual(draws.slice(0, 12));
  expect(mergeNewDraws(base, draws.slice(11, 13))).toBe(base);
  expect(mergeNewDraws(base, [{ ...draws[10], numbers: [1, 2, 3, 4, 5, 99] }])).toBe(base);
  expect(mergeNewDraws(base, 'x')).toBe(base);
  expect(mergeNewDraws(base, [null])).toBe(base);
  // 이미 가진 회차는 바뀌지 않는다
  expect(mergeNewDraws(base, [{ ...draws[0], bonus: 1 }])).toBe(base);
});

test('다음 추첨 회차는 달력으로 계산한다', () => {
  const last = { round: 1256, date: '2026-12-26', numbers: [], bonus: 0 };
  const at = (t: string) => nextRound(last, new Date(t));
  expect(at('2026-12-31T12:00:00+09:00')).toEqual({ round: 1257, date: '2027-01-02' });
  expect(at('2027-01-02T19:59:00+09:00').round).toBe(1257);
  expect(at('2027-01-02T20:01:00+09:00')).toEqual({ round: 1258, date: '2027-01-09' });
  expect(at('2026-01-01T00:00:00+09:00').round).toBe(1257);
});
