// 당첨번호 데이터의 모양과 검사. 앱과 update-data 명령이 함께 쓴다.

export interface Draw {
  round: number;
  /** 추첨일 YYYY-MM-DD */
  date: string;
  /** 오름차순 6개 */
  numbers: number[];
  bonus: number;
}

export interface DrawFile {
  /** true면 화면에 "예시 데이터"라고 크게 표시한다 */
  sample: boolean;
  source: string;
  updatedAt: string;
  draws: Draw[];
}

const isBall = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 45;

export function isValidNumbers(numbers: unknown): numbers is number[] {
  return Array.isArray(numbers) && numbers.length === 6 && numbers.every(isBall) && new Set(numbers).size === 6;
}

function isValidDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const time = Date.parse(date + 'T00:00:00Z');
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === date;
}

/** 문제 목록을 돌려준다. 비어 있으면 정상이다. */
export function findProblems(draws: Draw[], firstRound = 1): string[] {
  const problems: string[] = [];
  if (!Array.isArray(draws) || draws.length === 0) return ['데이터가 비어 있음'];
  draws.forEach((d, i) => {
    if (typeof d !== 'object' || d === null) {
      problems.push(`${firstRound + i}번째 자리: 형식이 잘못됨`);
      return;
    }
    const expected = firstRound + i;
    if (d.round !== expected) problems.push(`${expected}회가 있어야 할 자리에 ${d.round}회가 있음`);
    if (!isValidNumbers(d.numbers)) problems.push(`${d.round}회: 번호가 1~45 범위의 서로 다른 6개가 아님`);
    else {
      if (d.numbers.some((n, k) => k > 0 && n <= d.numbers[k - 1])) problems.push(`${d.round}회: 번호가 작은 순서가 아님`);
      if (!isBall(d.bonus)) problems.push(`${d.round}회: 보너스가 1~45 범위가 아님`);
      else if (d.numbers.includes(d.bonus)) problems.push(`${d.round}회: 보너스가 당첨번호와 겹침`);
    }
    if (!isValidDate(d.date)) problems.push(`${d.round}회: 추첨일이 잘못됨`);
    else if (i > 0 && draws[i - 1] && d.date <= draws[i - 1].date) problems.push(`${d.round}회: 추첨일 순서가 맞지 않음`);
  });
  return problems;
}

/** 가진 데이터 뒤에 이어지는 새 회차만 붙인다. 하나라도 이상하면 붙이지 않는다. */
export function mergeNewDraws(current: Draw[], incoming: unknown): Draw[] {
  if (!Array.isArray(incoming)) return current;
  const last = current[current.length - 1];
  const fresh = (incoming as Draw[])
    .filter((d) => d && Number.isInteger(d.round) && d.round > last.round)
    .sort((a, b) => a.round - b.round)
    .map(({ round, date, numbers, bonus }) => ({ round, date, numbers, bonus }));
  if (fresh.length === 0) return current;
  if (findProblems(fresh, last.round + 1).length > 0 || fresh[0].date <= last.date) return current;
  return [...current, ...fresh];
}

const DAY = 86_400_000;

/**
 * 지금 살 수 있는(아직 추첨 전인) 회차. 추첨은 매주 토요일이고 판매는 저녁 8시(한국 시각)에 끝난다.
 * 데이터가 오래됐어도 달력으로 계산해 맞는 회차를 돌려준다.
 */
export function nextRound(latest: Draw, now: Date): { round: number; date: string } {
  const base = Date.parse(latest.date + 'T20:00:00+09:00');
  const weeks = Math.max(1, Math.floor((now.getTime() - base) / (7 * DAY)) + 1);
  const date = new Date(Date.parse(latest.date + 'T00:00:00Z') + weeks * 7 * DAY).toISOString().slice(0, 10);
  return { round: latest.round + weeks, date };
}

/** 아직 데이터에 없는 회차의 추첨일. 매주 토요일이라 7일씩 더한다. */
export function dateOfRound(latest: Draw, round: number): string {
  return new Date(Date.parse(latest.date + 'T00:00:00Z') + (round - latest.round) * 7 * DAY).toISOString().slice(0, 10);
}

export function formatDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
