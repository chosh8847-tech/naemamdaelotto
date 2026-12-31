// 동행복권에서 당첨번호를 받아 src/data/draws.json에 저장한다.
//   npm run update-data            새 회차만 받기
//   npm run update-data -- --full  1회부터 모두 다시 받기
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { findProblems, type Draw, type DrawFile } from '../src/lib/data.ts';

const URL_BASE = 'https://www.dhlottery.co.kr/lt645/selectPstLt645Info.do';
const FILE = join(import.meta.dirname, '..', 'src', 'data', 'draws.json');
const CHUNK = 200;
const WAIT_MS = 2000;

// 받은 값이 맞는지 대조하는 기준
const KNOWN: Record<number, string> = {
  1204: '8,16,28,30,31,44+27',
  1256: '9,10,15,21,23,40+28',
};

class Stop extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function toDraw(row: Record<string, unknown>): Draw {
  const ymd = String(row.ltRflYmd);
  return {
    round: Number(row.ltEpsd),
    date: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`,
    numbers: [1, 2, 3, 4, 5, 6].map((i) => Number(row[`tm${i}WnNo`])).sort((a, b) => a - b),
    bonus: Number(row.bnsWnNo),
  };
}

async function fetchRange(from: number, to: number): Promise<Draw[]> {
  const res = await fetch(`${URL_BASE}?srchStrLtEpsd=${from}&srchEndLtEpsd=${to}`, {
    headers: { 'User-Agent': 'Mozilla/5.0', 'X-Requested-With': 'XMLHttpRequest' },
    redirect: 'manual',
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.text();
  if (res.status !== 200 || !(res.headers.get('content-type') ?? '').includes('json')) {
    throw new Stop(`동행복권이 요청을 막았거나 주소가 바뀐 것 같습니다 (응답 ${res.status}). 우회하지 않고 멈춥니다.`);
  }
  const list = JSON.parse(body)?.data?.list;
  if (!Array.isArray(list)) throw new Stop('응답 모양이 예전과 다릅니다. 프로그램을 고쳐야 합니다.');
  return list.map(toDraw);
}

async function main() {
  const full = process.argv.includes('--full') || !existsSync(FILE);
  const old: Draw[] = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as DrawFile).draws : [];
  const byRound = new Map<number, Draw>(full ? [] : old.map((d) => [d.round, d]));

  // 새 회차만 받을 때는 마지막 회차를 한 번 더 받아, 가진 값과 같은지 확인한다.
  let from = full ? 1 : old[old.length - 1].round;
  for (;;) {
    const to = from + CHUNK - 1;
    const rows = await fetchRange(from, to);
    console.log(`${from}~${to}회 요청: ${rows.length}개 받음`);
    for (const d of rows) {
      const had = old.find((o) => o.round === d.round);
      if (had && JSON.stringify(had) !== JSON.stringify(d)) {
        throw new Stop(`${d.round}회 값이 가진 파일과 다릅니다. 확인이 필요합니다.`);
      }
      byRound.set(d.round, d);
    }
    if (rows.length < CHUNK) break;
    from = to + 1;
    await sleep(WAIT_MS);
  }

  const draws = [...byRound.values()].sort((a, b) => a.round - b.round);
  const problems = findProblems(draws);
  if (draws.length < old.length) problems.push(`가진 파일(${old.length}회)보다 적게 받음(${draws.length}회)`);
  for (const [round, expected] of Object.entries(KNOWN)) {
    const d = draws[Number(round) - 1];
    if (!d || `${d.numbers.join(',')}+${d.bonus}` !== expected) problems.push(`${round}회가 확인용 값과 다름`);
  }
  if (problems.length > 0) throw new Stop('검사에서 문제가 나왔습니다:\n - ' + problems.slice(0, 20).join('\n - '));

  const last = draws[draws.length - 1];
  if (!full && draws.length === old.length) {
    console.log(`새 회차가 없습니다. 지금 ${last.round}회까지 있습니다.`);
    return;
  }
  const lines = draws.map((d) => '    ' + JSON.stringify(d)).join(',\n');
  const text = `{\n  "sample": false,\n  "source": "동행복권",\n  "updatedAt": "${new Date().toISOString()}",\n  "draws": [\n${lines}\n  ]\n}\n`;
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE + '.tmp', text, 'utf8');
  renameSync(FILE + '.tmp', FILE);
  console.log(`저장했습니다: 1회 ~ ${last.round}회 (${last.date}), 모두 ${draws.length}개. 검사 통과.`);
}

main().catch((e: unknown) => {
  console.error('\n[중단] ' + (e instanceof Error ? e.message : String(e)));
  console.error('기존 파일은 그대로 두었습니다.');
  process.exitCode = 1;
});
