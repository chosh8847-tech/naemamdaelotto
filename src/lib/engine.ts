// 조건에 맞는 번호를 찾는 부분. 화면과 상관없는 순수 계산만 둔다.

/** 숫자로 풀어 쓴 조건. 없는 항목은 꺼진 조건이다. */
export interface Rule {
  exclude?: number[];
  /**
   * 자주 나온 번호.
   * max: 한 게임에 0개부터 max개까지, 뽑는 게임을 모두 합쳐 1개 이상
   * total: 뽑는 게임을 모두 합쳐 정확히 total개
   */
  hot?: { numbers: number[]; max: number } | { numbers: number[]; total: number };
  /** 뽑는 게임을 모두 합쳐 이전 회차 번호가 0개부터 max개까지. 뽑을 때마다 개수를 무작위로 정한다. */
  prev?: { numbers: number[]; max: number };
  odd?: number;
  sum?: { min: number; max: number };
  /** 1~22 개수 */
  low?: number;
  /** 이웃한 번호 쌍의 최대 개수 */
  pairs?: number;
  decade?: number;
  ending?: number;
  /** 뺄 조합들의 comboKey */
  past?: Set<number>;
}

export type RuleKey = keyof Rule;

export const LOW_MAX = 22;
export const SUM_MIN = 21;
export const SUM_MAX = 255;
export const RANDOM_TRIES = 200_000;

/** 1~9, 10~19, 20~29, 30~39, 40~45 */
export const decadeOf = (n: number) => Math.floor(n / 10);

export const comboKey = (sorted: readonly number[]) => sorted.reduce((key, n) => key * 46 + n, 0);

// ---- 난수 ----

const buffer = new Uint32Array(4096);
let used = buffer.length;

function nextUint32(): number {
  if (used === buffer.length) {
    crypto.getRandomValues(buffer);
    used = 0;
  }
  return buffer[used++];
}

/** 0 이상 n 미만. 나머지 때문에 생기는 치우침을 없애려고 넘치는 값은 버리고 다시 뽑는다. */
export function randomBelow(n: number): number {
  const limit = Math.floor(0x1_0000_0000 / n) * n;
  let x = nextUint32();
  while (x >= limit) x = nextUint32();
  return x % n;
}

/** 0 이상 1 미만 */
const randomUnit = () => ((nextUint32() >>> 5) * 0x400_0000 + (nextUint32() >>> 6)) / 2 ** 53;

/** 무게에 비례해 자리 하나를 고른다. 무게가 모두 0이면 -1. */
function weighted(weights: number[]): number {
  let r = randomUnit() * weights.reduce((a, b) => a + b, 0);
  let last = -1;
  for (let i = 0; i < weights.length; i++) {
    if (weights[i] <= 0) continue;
    last = i;
    if (r < weights[i]) return i;
    r -= weights[i];
  }
  return last;
}

/** pool에서 겹치지 않게 count개. pool의 순서가 바뀐다. */
function take<T>(pool: T[], count: number): T[] {
  for (let i = 0; i < count; i++) {
    const j = i + randomBelow(pool.length - i);
    const t = pool[i];
    pool[i] = pool[j];
    pool[j] = t;
  }
  return pool.slice(0, count);
}

const shuffled = <T,>(list: T[]) => take(list.slice(), list.length);
const ascending = (c: number[]) => c.sort((a, b) => a - b);

// ---- 조건 검사 ----

interface Prepared {
  rule: Rule;
  pool: number[];
  hot: Uint8Array;
  prev: Uint8Array;
  /** 한 게임에 넣을 수 있는 자주 나온 번호 */
  hotMax: number;
  /** 5게임을 합친 자주 나온 번호가 정확히 이만큼이어야 할 때만 있다 */
  hotTotal?: number;
}

function prepare(rule: Rule): Prepared {
  const mark = (numbers: number[] = []) => {
    const a = new Uint8Array(46);
    for (const n of numbers) a[n] = 1;
    return a;
  };
  const excluded = mark(rule.exclude);
  const pool: number[] = [];
  for (let n = 1; n <= 45; n++) if (!excluded[n]) pool.push(n);
  const { hot } = rule;
  return {
    rule,
    pool,
    hot: mark(hot?.numbers),
    prev: mark(rule.prev?.numbers),
    hotMax: hot && 'max' in hot ? hot.max : 6,
    hotTotal: hot && 'total' in hot ? hot.total : undefined,
  };
}

/** 뽑힌 6개(작은 순서)가 한 게임 안에서 볼 수 있는 조건을 모두 지키는지. 제외수는 pool에서 이미 빠져 있다. */
function passes(c: number[], { rule, hot, hotMax }: Prepared): boolean {
  let sum = 0;
  let odd = 0;
  let low = 0;
  let pairs = 0;
  let hots = 0;
  const decades = [0, 0, 0, 0, 0];
  const endings = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 6; i++) {
    const n = c[i];
    sum += n;
    odd += n & 1;
    if (n <= LOW_MAX) low++;
    if (i > 0 && n === c[i - 1] + 1) pairs++;
    hots += hot[n];
    if (++decades[decadeOf(n)] > (rule.decade ?? 6)) return false;
    if (++endings[n % 10] > (rule.ending ?? 6)) return false;
  }
  if (rule.sum && (sum < rule.sum.min || sum > rule.sum.max)) return false;
  if (rule.odd !== undefined && odd !== rule.odd) return false;
  if (rule.low !== undefined && low !== rule.low) return false;
  if (rule.pairs !== undefined && pairs > rule.pairs) return false;
  if (hots > hotMax) return false;
  if (rule.past && rule.past.has(comboKey(c))) return false;
  return true;
}

/**
 * 한 게임 조건에 맞는 조합을 빠짐없이 훑는다. 이미 맞출 수 없게 된 갈래는 더 들어가지 않아서 빠르다.
 * visit이 받는 combo는 계속 다시 쓰는 배열이라, 남겨 두려면 복사해야 한다.
 */
function enumerate(p: Prepared, visit: (combo: number[], hots: number, prevs: number) => void): void {
  const { rule, pool, hot, prev, hotMax } = p;
  const size = pool.length;
  const picked = [0, 0, 0, 0, 0, 0];
  const decades = [0, 0, 0, 0, 0];
  const endings = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const maxDecade = rule.decade ?? 6;
  const maxEnding = rule.ending ?? 6;
  const maxPairs = rule.pairs ?? 5;
  // prefix[i] = pool 앞 i개의 합. 남은 번호로 만들 수 있는 가장 작은/큰 합을 구할 때 쓴다.
  const prefix = [0];
  for (const n of pool) prefix.push(prefix[prefix.length - 1] + n);

  const reachable = (have: number, target: number | undefined, left: number) =>
    target === undefined || (have <= target && have + left >= target);

  const walk = (depth: number, start: number, sum: number, odd: number, low: number, pairs: number, hots: number, prevs: number): void => {
    if (depth === 6) {
      if (!rule.past || !rule.past.has(comboKey(picked))) visit(picked, hots, prevs);
      return;
    }
    const left = 5 - depth;
    for (let i = start; i + left < size; i++) {
      const n = pool[i];
      const sum2 = sum + n;
      if (rule.sum) {
        // 뒤로 갈수록 가장 작은 합이 커지므로, 이미 넘치면 이 갈래는 끝이다.
        if (sum2 + prefix[i + 1 + left] - prefix[i + 1] > rule.sum.max) break;
        if (sum2 + prefix[size] - prefix[size - left] < rule.sum.min) continue;
      }
      const odd2 = odd + (n & 1);
      if (!reachable(odd2, rule.odd, left)) continue;
      const low2 = low + (n <= LOW_MAX ? 1 : 0);
      if (!reachable(low2, rule.low, left)) continue;
      const pairs2 = pairs + (depth > 0 && picked[depth - 1] === n - 1 ? 1 : 0);
      if (pairs2 > maxPairs) continue;
      const hots2 = hots + hot[n];
      if (hots2 > hotMax) continue;
      const d = decadeOf(n);
      const e = n % 10;
      if (decades[d] >= maxDecade || endings[e] >= maxEnding) continue;
      picked[depth] = n;
      decades[d]++;
      endings[e]++;
      walk(depth + 1, i + 1, sum2, odd2, low2, pairs2, hots2, prevs + prev[n]);
      decades[d]--;
      endings[e]--;
    }
  };
  walk(0, 0, 0, 0, 0, 0, 0, 0);
}

// ---- 여러 게임을 합친 개수 맞추기 ----
// 한 게임을 '자주 나온 번호 h개, 이전 회차 번호 q개'인 칸(cell)으로 나누고,
// 어느 칸에서 몇 게임씩 뽑아야 합친 개수가 맞는지 정한다.

const cellOf = (hots: number, prevs: number) => hots * 7 + prevs;
const CELLS = 49;

/** n개 중 k개를 고르는 방법의 수 */
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

type Plan = { cell: number; count: number }[];

/**
 * 칸마다 조합이 sizes개 있을 때, games게임을 어느 칸에서 뽑을지 정한다.
 * 이전 회차 번호의 합은 order에 적힌 차례로 되는 것을 쓰고, 그 안에서는 가능한 묶음이 모두 같은 확률이다.
 * 가능한 방법이 없으면 null.
 */
function makePlan(sizes: number[], games: number, p: Prepared, order: number[]): Plan | null {
  const maxH = p.rule.hot ? (p.hotTotal ?? games * 6) : 0;
  const maxQ = Math.max(...order);
  const at = (g: number, h: number, q: number) => (g * (maxH + 1) + h) * (maxQ + 1) + q;
  const length = at(games, maxH, maxQ) + 1;
  const cells = sizes.map((_, i) => i).filter((i) => sizes[i] > 0);

  // tables[i] = 앞의 칸 i개만 써서 (게임 수, 자주 나온 번호 합, 이전 회차 합)을 만드는 방법의 수
  const tables = [new Float64Array(length)];
  tables[0][0] = 1;
  const ways = cells.map((cell) => Array.from({ length: games + 1 }, (_, m) => choose(sizes[cell], m)));
  cells.forEach((cell, i) => {
    const h1 = Math.floor(cell / 7);
    const q1 = cell % 7;
    const from = tables[i];
    const to = new Float64Array(length);
    for (let g = 0; g <= games; g++) {
      for (let h = 0; h <= maxH; h++) {
        for (let q = 0; q <= maxQ; q++) {
          const v = from[at(g, h, q)];
          if (v === 0) continue;
          for (let m = 0; g + m <= games && h + m * h1 <= maxH && q + m * q1 <= maxQ; m++) to[at(g + m, h + m * h1, q + m * q1)] += v * ways[i][m];
        }
      }
    }
    tables.push(to);
  });

  const last = tables[cells.length];
  // 개수로 정하기는 합쳐서 1개 이상이면 된다
  const firstH = p.hotTotal ?? (p.rule.hot ? 1 : 0);
  for (const total of order) {
    let h = firstH + weighted(Array.from({ length: maxH - firstH + 1 }, (_, i) => last[at(games, firstH + i, total)]));
    if (h < firstH) continue;
    let q = total;
    let g = games;
    const plan: Plan = [];
    for (let i = cells.length - 1; i >= 0; i--) {
      const h1 = Math.floor(cells[i] / 7);
      const q1 = cells[i] % 7;
      const m = weighted(ways[i].map((w, k) => (k <= g && k * h1 <= h && k * q1 <= q ? w * tables[i][at(g - k, h - k * h1, q - k * q1)] : 0)));
      if (m > 0) plan.push({ cell: cells[i], count: m });
      g -= m;
      h -= m * h1;
      q -= m * q1;
    }
    return plan;
  }
  return null;
}

/** 자주 나온 번호와 이전 회차 번호에 모두 드는 것, 하나에만 드는 것, 둘 다 아닌 것 */
function groupsOf({ pool, hot, prev }: Prepared): number[][] {
  const groups: number[][] = [[], [], [], []];
  for (const n of pool) groups[(hot[n] ? 0 : 2) + (prev[n] ? 0 : 1)].push(n);
  return groups;
}

/** 칸에 맞게 네 묶음에서 몇 개씩 꺼낼지. 둘 다에 드는 번호의 개수마다 하나씩이다. */
function sharesOf(cell: number): number[][] {
  const h = Math.floor(cell / 7);
  const q = cell % 7;
  return [0, 1, 2, 3, 4, 5, 6].map((both) => [both, h - both, q - both, 6 - h - q + both]).filter((s) => s.every((x) => x >= 0));
}

const waysOf = (groups: number[][], share: number[]) => groups.reduce((w, g, i) => w * choose(g.length, share[i]), 1);

// ---- 뽑기 ----

/** 무작위로 찾아본다. 정한 횟수 안에 못 찾으면 null, 확실히 불가능하면 빈 목록. */
function pickSeparate(p: Prepared, count: number, tries: number): number[][] | null {
  if (p.pool.length < 6) return [];
  const pool = p.pool.slice();
  let t = 0;
  while (t < tries) {
    const found = new Map<number, number[]>();
    for (; t < tries && found.size < count; t++) {
      const c = ascending(take(pool, 6));
      if (passes(c, p)) found.set(comboKey(c), c);
    }
    if (found.size < count) return null;
    const games = [...found.values()];
    // 자주 나온 번호가 한 게임에도 없으면 묶음 전체를 다시 뽑는다
    if (!p.rule.hot || games.some((g) => g.some((n) => p.hot[n]))) return games;
  }
  return null;
}

/** 합친 개수까지 맞춰 무작위로 찾아본다. 돌려주는 값은 pickSeparate와 같다. */
function pickTogether(p: Prepared, count: number, tries: number, order: number[]): number[][] | null {
  const groups = groupsOf(p);
  const sizes = Array.from({ length: CELLS }, (_, cell) =>
    Math.floor(cell / 7) > p.hotMax ? 0 : sharesOf(cell).reduce((sum, share) => sum + waysOf(groups, share), 0),
  );
  const plan = makePlan(sizes, count, p, order);
  // 다른 조건을 보기 전부터 개수를 맞출 수 없다
  if (!plan) return [];
  const games: number[][] = [];
  for (const { cell, count: need } of plan) {
    const shares = sharesOf(cell);
    const weights = shares.map((share) => waysOf(groups, share));
    const found = new Map<number, number[]>();
    for (let t = 0; t < tries && found.size < need; t++) {
      const share = shares[weighted(weights)];
      const c = ascending(groups.flatMap((g, i) => take(g, share[i])));
      if (passes(c, p)) found.set(comboKey(c), c);
    }
    if (found.size < need) return null;
    games.push(...found.values());
  }
  return shuffled(games);
}

/** 맞는 조합을 빠짐없이 훑어서 뽑는다. 여기서 빈 목록이면 정말 불가능하다. */
function pickExact(p: Prepared, count: number, order: number[], together: boolean): number[][] {
  const sizes = Array<number>(CELLS).fill(0);
  const samples = Array.from({ length: CELLS }, (): number[][] => []);
  enumerate(p, (c, hots, prevs) => {
    const cell = cellOf(hots, prevs);
    const seen = ++sizes[cell];
    const list = samples[cell];
    // 칸마다 count개를 고르게 남긴다 (저수지 표본)
    if (list.length < count) list.push(c.slice());
    else {
      const j = randomBelow(seen);
      if (j < count) list[j] = c.slice();
    }
  });
  const all = sizes.reduce((a, b) => a + b, 0);
  // 합친 개수를 정한 조건이 있으면 다 만들어야 하고, 아니면 있는 만큼만 뽑는다
  const games = together ? count : Math.min(count, all);
  if (games === 0) return [];
  const plan = makePlan(sizes, games, p, order);
  return plan ? shuffled(plan.flatMap(({ cell, count: need }) => take(samples[cell], need))) : [];
}

/**
 * 서로 다른 게임을 count개까지 뽑는다.
 * 돌려준 개수가 count보다 적으면 조건에 맞는 조합이 정말 그만큼뿐이고, 비어 있으면 불가능한 조건이다.
 */
export function pick(rule: Rule, count: number, tries = RANDOM_TRIES): number[][] {
  const p = prepare(rule);
  const together = p.hotTotal !== undefined || rule.prev !== undefined;
  // 이전 회차 번호를 몇 개 섞을지. 0개도 똑같은 기회이고, 앞의 것이 안 되면 다음 것으로 넘어간다.
  const order = shuffled(Array.from({ length: Math.min(rule.prev?.max ?? 0, count * 6) + 1 }, (_, i) => i));
  const quick = together ? pickTogether(p, count, tries / 10, order) : pickSeparate(p, count, tries);
  return quick ?? pickExact(p, count, order, together);
}

export const isPossible = (rule: Rule, count = 5) => pick(rule, count).length > 0;

function without(rule: Rule, keys: RuleKey[]): Rule {
  const copy = { ...rule };
  for (const k of keys) delete copy[k];
  return copy;
}

export interface Advice {
  /** one: 이 중 하나만 풀면 된다 / all: 이것들을 함께 풀어야 한다 */
  kind: 'one' | 'all';
  keys: RuleKey[];
}

/** 불가능한 조건에서 무엇을 풀면 되는지 찾는다. */
export function advise(rule: Rule): Advice {
  const keys = (Object.keys(rule) as RuleKey[]).filter((k) => rule[k] !== undefined);
  const single = keys.filter((k) => isPossible(without(rule, [k])));
  if (single.length > 0) return { kind: 'one', keys: single };
  // 다 푼 상태에서 하나씩 되돌려 보고, 되돌릴 수 없는 것만 남긴다.
  const dropped = new Set(keys);
  for (const k of keys) {
    dropped.delete(k);
    if (!isPossible(without(rule, [...dropped]))) dropped.add(k);
  }
  return { kind: 'all', keys: [...dropped] };
}

// ---- 화면이 부르는 두 가지 일 ----

export type Job = { kind: 'draw'; rule: Rule; count: number } | { kind: 'auto'; rule: Rule; count: number };

export interface JobResult {
  games: number[][];
  /** 하나도 못 뽑았을 때만 있다 */
  advice?: Advice;
  /** 원터치에서 합계 범위를 넓혔을 때만 있다 */
  widenedSum?: { min: number; max: number };
}

export function runJob(job: Job): JobResult {
  let { rule } = job;
  let games = pick(rule, job.count);
  if (job.kind === 'draw') return games.length > 0 ? { games } : { games, advice: advise(rule) };

  let widenedSum: JobResult['widenedSum'];
  while (games.length === 0 && rule.sum && (rule.sum.min > SUM_MIN || rule.sum.max < SUM_MAX)) {
    widenedSum = { min: Math.max(SUM_MIN, rule.sum.min - 10), max: Math.min(SUM_MAX, rule.sum.max + 10) };
    rule = { ...rule, sum: widenedSum };
    games = pick(rule, job.count);
  }
  return games.length > 0 ? { games, widenedSum } : { games, advice: advise(rule) };
}
